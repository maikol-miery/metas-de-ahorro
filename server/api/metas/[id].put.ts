import { Meta, SubMeta, CeldaCuadricula, HistorialAbono } from '../../models'
import { sequelize } from '../../utils/db'
import { esquemaEditarMeta } from '../../utils/esquemasZod'
import { generarMontosCuadricula } from '../../utils/generadorCuadricula'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const metaId = Number(getRouterParam(event, 'id'))
  if (!metaId || isNaN(metaId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID de meta inválido' })
  }

  const cuerpo = await readBody(event)
  const validacion = esquemaEditarMeta.safeParse(cuerpo)
  if (!validacion.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validacion.error.errors[0]?.message || 'Datos de la meta inválidos'
    })
  }

  const meta = await Meta.findByPk(metaId)
  if (!meta) {
    throw createError({ statusCode: 404, statusMessage: 'Meta no encontrada' })
  }

  if (meta.creadorId !== sesion.id) {
    throw createError({ statusCode: 403, statusMessage: 'Solo el creador de la meta puede editarla' })
  }

  const { titulo, descripcion, montoObjetivo, topeMaximoCelda, esCompartida, submetas } = validacion.data
  const topeAjustado = Math.min(topeMaximoCelda, montoObjetivo)

  const cambioCuadricula =
    Number(meta.montoObjetivo) !== Number(montoObjetivo) ||
    Number(meta.topeMaximoCelda) !== Number(topeAjustado)

  await sequelize.transaction(async (t) => {
    const celdasExistentes = await CeldaCuadricula.findAll({
      where: { metaId },
      transaction: t
    })

    const totalTachado = Math.round(
      celdasExistentes
        .filter((c) => c.estaTachada)
        .reduce((acc, c) => acc + Number(c.monto), 0) * 100
    ) / 100

    if (montoObjetivo < totalTachado) {
      throw createError({
        statusCode: 400,
        statusMessage: `El monto objetivo ($${montoObjetivo}) no puede ser menor a lo ya ahorrado en cuadritos ($${totalTachado}).`
      })
    }

    if (cambioCuadricula) {
      // Conservar las celdas ya tachadas y regenerar únicamente las pendientes
      await CeldaCuadricula.destroy({
        where: { metaId, estaTachada: false },
        transaction: t
      })

      const montoRestante = Math.round((montoObjetivo - totalTachado) * 100) / 100
      if (montoRestante > 0) {
        const nuevosMontos = generarMontosCuadricula(montoRestante, topeAjustado)
        const nuevasCeldas = nuevosMontos.map((monto) => ({
          metaId,
          monto,
          estaTachada: false,
          tachadaPorUsuarioId: null,
          fechaTachado: null
        }))
        await CeldaCuadricula.bulkCreate(nuevasCeldas, { transaction: t })
      }
    }

    // Sincronizar submetas si se enviaron desde el modal de edición
    if (Array.isArray(submetas)) {
      const idsConservados = submetas.filter((s) => s.id).map((s) => s.id as number)
      const submetasActuales = await SubMeta.findAll({ where: { metaId }, transaction: t })

      for (const smActual of submetasActuales) {
        if (!idsConservados.includes(smActual.id)) {
          await smActual.destroy({ transaction: t })
        }
      }

      for (let i = 0; i < submetas.length; i++) {
        const sm = submetas[i]
        if (sm.id) {
          await SubMeta.update(
            {
              titulo: sm.titulo.trim(),
              montoObjetivo: sm.montoObjetivo,
              icono: sm.icono || '🎯',
              orden: i + 1
            },
            { where: { id: sm.id, metaId }, transaction: t }
          )
        } else {
          await SubMeta.create(
            {
              metaId,
              titulo: sm.titulo.trim(),
              montoObjetivo: sm.montoObjetivo,
              icono: sm.icono || '🎯',
              orden: i + 1
            },
            { transaction: t }
          )
        }
      }
    }

    // Recalcular estado de la meta
    const historialAbonosLibres = await HistorialAbono.findAll({
      where: { metaId, tipo: 'abono_libre' },
      transaction: t
    })
    const totalLibres = historialAbonosLibres.reduce((acc, h) => acc + Number(h.monto), 0)
    const granTotal = totalTachado + totalLibres

    meta.titulo = titulo.trim()
    meta.descripcion = descripcion?.trim() || null
    meta.montoObjetivo = montoObjetivo
    meta.topeMaximoCelda = topeAjustado
    meta.esCompartida = esCompartida
    meta.estado = granTotal >= montoObjetivo ? 'completada' : 'activa'

    await meta.save({ transaction: t })
  })

  return {
    mensaje: '¡Meta actualizada correctamente!',
    id: meta.id
  }
})
