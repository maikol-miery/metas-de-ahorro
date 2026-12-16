import { CuentaFinanza } from '../../../models'
import { obtenerTasaBcvActual, redondear2 } from '../../../utils/tasaBcv'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const query = getQuery(event)
  const incluirArchivadas = query.incluirArchivadas === '1'

  const where: Record<string, any> = { usuarioId: sesion.id }
  if (!incluirArchivadas) {
    where.activa = true
  }

  const [cuentas, tasa] = await Promise.all([
    CuentaFinanza.findAll({
      where,
      order: [
        ['esPrincipal', 'DESC'],
        ['createdAt', 'ASC']
      ]
    }),
    obtenerTasaBcvActual()
  ])

  const tasaValor = tasa.valorBsPorUsd

  const cuentasFormateadas = cuentas.map((c) => {
    const saldo = Number(c.saldoActual)
    const equivalenteUsdHoy = c.moneda === 'VES'
      ? (tasaValor > 0 ? redondear2(saldo / tasaValor) : 0)
      : redondear2(saldo)
    const equivalenteVesHoy = c.moneda === 'VES'
      ? redondear2(saldo)
      : redondear2(saldo * tasaValor)

    return {
      ...c.toJSON(),
      saldoActual: saldo,
      equivalenteUsdHoy,
      equivalenteVesHoy
    }
  })

  return {
    tasa,
    cuentas: cuentasFormateadas
  }
})
