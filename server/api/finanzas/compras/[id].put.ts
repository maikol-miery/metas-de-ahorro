import { ItemCompraPendiente } from '../../../models'
import { esquemaEditarCompraPendiente } from '../../../utils/esquemasZod'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const id = Number(getRouterParam(event, 'id'))
  if (!id || isNaN(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID inválido' })
  }

  const cuerpo = await readBody(event)
  const validacion = esquemaEditarCompraPendiente.safeParse(cuerpo)
  if (!validacion.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validacion.error.errors[0]?.message || 'Datos inválidos'
    })
  }

  const item = await ItemCompraPendiente.findOne({
    where: { id, usuarioId: sesion.id }
  })
  if (!item) {
    throw createError({ statusCode: 404, statusMessage: 'Artículo no encontrado' })
  }

  const datos = validacion.data
  if (datos.titulo !== undefined) item.titulo = datos.titulo.trim()
  if (datos.precioEstimado !== undefined) item.precioEstimado = datos.precioEstimado
  if (datos.moneda !== undefined) item.moneda = datos.moneda
  if (datos.prioridad !== undefined) item.prioridad = datos.prioridad
  if (datos.categoriaId !== undefined) item.categoriaId = datos.categoriaId
  if (datos.nota !== undefined) item.nota = datos.nota?.trim() || null
  if (datos.estado !== undefined) {
    item.estado = datos.estado
    item.fechaComprado = datos.estado === 'comprado' ? new Date() : null
  }

  await item.save()

  return {
    mensaje: '¡Artículo actualizado!',
    compra: item
  }
})
