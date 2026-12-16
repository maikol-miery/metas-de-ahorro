import { CategoriaFinanza, MovimientoFinanza, IngresoFijo, EgresoFijo } from '../../../models'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const id = Number(getRouterParam(event, 'id'))
  if (!id || isNaN(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID de categoría inválido' })
  }

  const categoria = await CategoriaFinanza.findOne({
    where: { id, usuarioId: sesion.id }
  })
  if (!categoria) {
    throw createError({ statusCode: 404, statusMessage: 'Categoría no encontrada' })
  }

  const [movs, ingresos, egresos] = await Promise.all([
    MovimientoFinanza.count({ where: { usuarioId: sesion.id, categoriaId: id } }),
    IngresoFijo.count({ where: { usuarioId: sesion.id, categoriaId: id } }),
    EgresoFijo.count({ where: { usuarioId: sesion.id, categoriaId: id } })
  ])

  if (movs > 0 || ingresos > 0 || egresos > 0) {
    categoria.activa = false
    await categoria.save()
    return {
      mensaje: 'Categoría archivada (se conservó en movimientos pasados).',
      archivada: true
    }
  }

  await categoria.destroy()
  return {
    mensaje: 'Categoría eliminada correctamente.',
    archivada: false
  }
})
