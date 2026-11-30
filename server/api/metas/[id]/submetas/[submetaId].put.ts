import { Meta, MiembroMeta, SubMeta } from '../../../../models'
import { sequelize } from '../../../../utils/db'
import { esquemaSubMeta } from '../../../../utils/esquemasZod'
import { sincronizarObjetivoDesdeSubmetas } from '../../../../utils/sincronizarObjetivoMeta'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const metaId = Number(getRouterParam(event, 'id'))
  const submetaId = Number(getRouterParam(event, 'submetaId'))
  if (!metaId || isNaN(metaId) || !submetaId || isNaN(submetaId)) {
    throw createError({ statusCode: 400, statusMessage: 'Parámetros inválidos' })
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

  const submeta = await SubMeta.findOne({ where: { id: submetaId, metaId } })
  if (!submeta) {
    throw createError({ statusCode: 404, statusMessage: 'Sub-meta no encontrada' })
  }

  await sequelize.transaction(async (t) => {
    submeta.titulo = validacion.data.titulo.trim()
    submeta.montoObjetivo = validacion.data.montoObjetivo
    submeta.icono = validacion.data.icono || '🎯'
    await submeta.save({ transaction: t })

    await sincronizarObjetivoDesdeSubmetas(metaId, t)
  })

  return {
    mensaje: '¡Hito actualizado!',
    submeta
  }
})
