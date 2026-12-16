import { CategoriaFinanza } from '../../../models'
import { esquemaCrearCategoriaFinanza } from '../../../utils/esquemasZod'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const cuerpo = await readBody(event)
  const validacion = esquemaCrearCategoriaFinanza.safeParse(cuerpo)
  if (!validacion.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validacion.error.errors[0]?.message || 'Datos de categoría inválidos'
    })
  }

  const datos = validacion.data
  const categoria = await CategoriaFinanza.create({
    usuarioId: sesion.id,
    nombre: datos.nombre.trim(),
    icono: datos.icono || '🏷️',
    color: datos.color || '#3B82F6',
    tipo: datos.tipo,
    activa: true
  })

  return {
    mensaje: '¡Categoría creada!',
    categoria
  }
})
