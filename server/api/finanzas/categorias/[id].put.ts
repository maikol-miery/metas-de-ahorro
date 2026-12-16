import { CategoriaFinanza } from '../../../models'
import { esquemaEditarCategoriaFinanza } from '../../../utils/esquemasZod'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const id = Number(getRouterParam(event, 'id'))
  if (!id || isNaN(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID de categoría inválido' })
  }

  const cuerpo = await readBody(event)
  const validacion = esquemaEditarCategoriaFinanza.safeParse(cuerpo)
  if (!validacion.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validacion.error.errors[0]?.message || 'Datos de categoría inválidos'
    })
  }

  const categoria = await CategoriaFinanza.findOne({
    where: { id, usuarioId: sesion.id }
  })
  if (!categoria) {
    throw createError({ statusCode: 404, statusMessage: 'Categoría no encontrada' })
  }

  const datos = validacion.data
  if (datos.nombre !== undefined) categoria.nombre = datos.nombre.trim()
  if (datos.icono !== undefined) categoria.icono = datos.icono
  if (datos.color !== undefined) categoria.color = datos.color
  if (datos.tipo !== undefined) categoria.tipo = datos.tipo
  if (datos.activa !== undefined) categoria.activa = datos.activa

  await categoria.save()

  return {
    mensaje: '¡Categoría actualizada!',
    categoria
  }
})
