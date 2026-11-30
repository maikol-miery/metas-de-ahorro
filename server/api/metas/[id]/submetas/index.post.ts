import { Meta, MiembroMeta, SubMeta } from '../../../../models'
import { esquemaSubMeta } from '../../../../utils/esquemasZod'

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
  const validacion = esquemaSubMeta.safeParse(cuerpo)
  if (!validacion.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validacion.error.errors[0]?.message || 'Datos de sub-meta inválidos'
    })
  }

  const meta = await Meta.findByPk(metaId)
  if (!meta) {
    throw createError({ statusCode: 404, statusMessage: 'Meta no encontrada' })
  }

  const membresia = await MiembroMeta.findOne({ where: { metaId, usuarioId: sesion.id } })
  if (meta.creadorId !== sesion.id && !membresia) {
    throw createError({ statusCode: 403, statusMessage: 'No tienes permiso para modificar esta meta' })
  }

  const totalActual = await SubMeta.count({ where: { metaId } })
  const nuevaSubMeta = await SubMeta.create({
    metaId,
    titulo: validacion.data.titulo.trim(),
    montoObjetivo: validacion.data.montoObjetivo,
    icono: validacion.data.icono || '🎯',
    orden: totalActual + 1
  })

  return {
    mensaje: '¡Hito agregado al camino!',
    submeta: nuevaSubMeta
  }
})
