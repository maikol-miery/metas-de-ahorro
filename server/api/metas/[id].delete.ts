import { Meta, MiembroMeta, SubMeta, CeldaCuadricula, HistorialAbono } from '../../models'
import { sequelize } from '../../utils/db'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const metaId = Number(getRouterParam(event, 'id'))
  if (!metaId || isNaN(metaId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID de meta inválido' })
  }

  const meta = await Meta.findByPk(metaId)
  if (!meta) {
    throw createError({ statusCode: 404, statusMessage: 'Meta no encontrada' })
  }

  if (meta.creadorId !== sesion.id) {
    throw createError({ statusCode: 403, statusMessage: 'Solo el creador de la meta puede eliminarla' })
  }

  await sequelize.transaction(async (t) => {
    await HistorialAbono.destroy({ where: { metaId }, transaction: t })
    await CeldaCuadricula.destroy({ where: { metaId }, transaction: t })
    await SubMeta.destroy({ where: { metaId }, transaction: t })
    await MiembroMeta.destroy({ where: { metaId }, transaction: t })
    await meta.destroy({ transaction: t })
  })

  return {
    mensaje: 'Meta eliminada correctamente'
  }
})
