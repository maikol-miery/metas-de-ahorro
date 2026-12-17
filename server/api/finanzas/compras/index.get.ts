import { ItemCompraPendiente, CategoriaFinanza } from '../../../models'
import { obtenerTasaBcvActual, redondear2 } from '../../../utils/tasaBcv'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const [items, tasa] = await Promise.all([
    ItemCompraPendiente.findAll({
      where: { usuarioId: sesion.id },
      include: [
        { model: CategoriaFinanza, as: 'categoria', attributes: ['id', 'nombre', 'icono', 'color'] }
      ],
      order: [
        ['estado', 'ASC'],
        ['createdAt', 'DESC']
      ]
    }),
    obtenerTasaBcvActual()
  ])

  const tasaValor = tasa.valorBsPorUsd
  let totalEstimadoUsd = 0
  let totalEstimadoVes = 0

  const compras = items.map((item) => {
    const json = item.toJSON() as any
    let eqUsd: number | null = null
    let eqVes: number | null = null

    if (json.precioEstimado !== null && json.precioEstimado !== undefined) {
      const precio = Number(json.precioEstimado)
      if (json.moneda === 'VES') {
        eqVes = redondear2(precio)
        eqUsd = tasaValor > 0 ? redondear2(precio / tasaValor) : 0
      } else {
        eqUsd = redondear2(precio)
        eqVes = redondear2(precio * tasaValor)
      }

      if (json.estado === 'pendiente') {
        totalEstimadoUsd += eqUsd
        totalEstimadoVes += eqVes
      }
    }

    return {
      ...json,
      equivalenteUsdHoy: eqUsd,
      equivalenteVesHoy: eqVes
    }
  })

  return {
    compras,
    totalPendienteUsd: redondear2(totalEstimadoUsd),
    totalPendienteVes: redondear2(totalEstimadoVes)
  }
})
