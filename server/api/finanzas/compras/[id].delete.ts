import { ItemCompraPendiente } from '../../../models'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const id = Number(getRouterParam(event, 'id'))
  if (!id || isNaN(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID inválido' })
  }

  const item = await ItemCompraPendiente.findOne({
    where: { id, usuarioId: sesion.id }
  })
  if (!item) {
    throw createError({ statusCode: 404, statusMessage: 'Artículo no encontrado' })
  }

  await item.destroy()

  return {
    mensaje: 'Eliminado de la lista de compras.'
  }
})
