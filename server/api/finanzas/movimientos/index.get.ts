import { Op } from 'sequelize'
import { MovimientoFinanza, CuentaFinanza, CategoriaFinanza } from '../../../models'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const query = getQuery(event)
  const where: Record<string, any> = {
    usuarioId: sesion.id,
    estadoTelegram: 'confirmado'
  }

  if (query.tipo === 'ingreso' || query.tipo === 'gasto' || query.tipo === 'transferencia') {
    where.tipo = query.tipo
  }

  if (query.origen === 'web' || query.origen === 'telegram') {
    where.origen = query.origen
  }

  if (query.categoriaId && !isNaN(Number(query.categoriaId))) {
    where.categoriaId = Number(query.categoriaId)
  }

  if (query.cuentaId && !isNaN(Number(query.cuentaId))) {
    const cid = Number(query.cuentaId)
    where[Op.or] = [{ cuentaId: cid }, { cuentaDestinoId: cid }]
  }

  if (query.desde || query.hasta) {
    const rango: Record<symbol, Date> = {}
    if (query.desde) {
      const d = new Date(String(query.desde))
      if (!isNaN(d.getTime())) rango[Op.gte] = d
    }
    if (query.hasta) {
      const h = new Date(String(query.hasta))
      if (!isNaN(h.getTime())) rango[Op.lte] = h
    }
    if (Object.getOwnPropertySymbols(rango).length > 0) {
      where.fechaMovimiento = rango
    }
  }

  const limite = Math.min(Math.max(Number(query.limite) || 100, 1), 300)

  const movimientos = await MovimientoFinanza.findAll({
    where,
    include: [
      { model: CuentaFinanza, as: 'cuenta', attributes: ['id', 'nombre', 'moneda', 'icono', 'color'] },
      { model: CuentaFinanza, as: 'cuentaDestino', attributes: ['id', 'nombre', 'moneda', 'icono', 'color'] },
      { model: CategoriaFinanza, as: 'categoria', attributes: ['id', 'nombre', 'icono', 'color', 'tipo'] }
    ],
    order: [
      ['fechaMovimiento', 'DESC'],
      ['id', 'DESC']
    ],
    limit: limite
  })

  return { movimientos }
})
