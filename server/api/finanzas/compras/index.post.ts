import { ItemCompraPendiente, CategoriaFinanza } from '../../../models'
import { esquemaCrearCompraPendiente } from '../../../utils/esquemasZod'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const cuerpo = await readBody(event)
  const validacion = esquemaCrearCompraPendiente.safeParse(cuerpo)
  if (!validacion.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validacion.error.errors[0]?.message || 'Datos inválidos'
    })
  }

  const datos = validacion.data
  if (datos.categoriaId) {
    const cat = await CategoriaFinanza.findOne({
      where: { id: datos.categoriaId, usuarioId: sesion.id, activa: true }
    })
    if (!cat) {
      throw createError({ statusCode: 404, statusMessage: 'La categoría seleccionada no existe' })
    }
  }

  const compra = await ItemCompraPendiente.create({
    usuarioId: sesion.id,
    titulo: datos.titulo.trim(),
    precioEstimado: datos.precioEstimado ?? null,
    moneda: datos.moneda,
    prioridad: datos.prioridad,
    categoriaId: datos.categoriaId || null,
    nota: datos.nota?.trim() || null,
    estado: 'pendiente'
  })

  return {
    mensaje: '¡Agregado a tu lista de compras pendientes!',
    compra
  }
})
