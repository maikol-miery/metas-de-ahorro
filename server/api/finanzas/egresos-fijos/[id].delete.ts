import { EgresoFijo, PagoEgresoProgramado } from '../../../models'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const id = Number(getRouterParam(event, 'id'))
  if (!id || isNaN(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID inválido' })
  }

  const egreso = await EgresoFijo.findOne({
    where: { id, usuarioId: sesion.id }
  })
  if (!egreso) {
    throw createError({ statusCode: 404, statusMessage: 'Egreso fijo no encontrado' })
  }

  egreso.activo = false
  await egreso.save()

  await PagoEgresoProgramado.destroy({
    where: { egresoFijoId: id, usuarioId: sesion.id, estado: 'pendiente' }
  })

  return {
    mensaje: 'Egreso fijo desactivado correctamente.'
  }
})
