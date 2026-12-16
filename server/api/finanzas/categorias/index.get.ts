import { CategoriaFinanza } from '../../../models'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const query = getQuery(event)
  const where: Record<string, any> = {
    usuarioId: sesion.id,
    activa: true
  }

  if (query.tipo === 'ingreso' || query.tipo === 'gasto') {
    where.tipo = query.tipo
  }

  const categorias = await CategoriaFinanza.findAll({
    where,
    order: [
      ['tipo', 'ASC'],
      ['nombre', 'ASC']
    ]
  })

  return { categorias }
})
