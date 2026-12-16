import { IngresoFijo, CobroProgramado } from '../../../models'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const id = Number(getRouterParam(event, 'id'))
  if (!id || isNaN(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID inválido' })
  }

  const ingreso = await IngresoFijo.findOne({
    where: { id, usuarioId: sesion.id }
  })
  if (!ingreso) {
    throw createError({ statusCode: 404, statusMessage: 'Ingreso fijo no encontrado' })
  }

  ingreso.activo = false
  await ingreso.save()

  await CobroProgramado.destroy({
    where: { ingresoFijoId: id, usuarioId: sesion.id, estado: ['pendiente', 'atrasado'] }
  })

  return {
    mensaje: 'Ingreso fijo desactivado correctamente.'
  }
})
