import { MovimientoFinanza, CuentaFinanza } from '../../../models'
import { sequelize } from '../../../utils/db'
import { convertirAMonedaCuenta, redondear2 } from '../../../utils/tasaBcv'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const id = Number(getRouterParam(event, 'id'))
  if (!id || isNaN(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID de movimiento inválido' })
  }

  await sequelize.transaction(async (t) => {
    const mov = await MovimientoFinanza.findOne({
      where: { id, usuarioId: sesion.id },
      transaction: t
    })
    if (!mov) {
      throw createError({ statusCode: 404, statusMessage: 'Movimiento no encontrado' })
    }

    // Solo revertir saldos si el movimiento estaba confirmado
    if (mov.estadoTelegram === 'confirmado' && mov.cuentaId) {
      const cuentaOrigen = await CuentaFinanza.findOne({
        where: { id: mov.cuentaId, usuarioId: sesion.id },
        transaction: t
      })

      if (cuentaOrigen) {
        const montoEnOrigen = convertirAMonedaCuenta(
          Number(mov.montoOriginal),
          mov.monedaOriginal,
          cuentaOrigen.moneda,
          Number(mov.tasaBcv)
        )

        if (mov.tipo === 'ingreso') {
          cuentaOrigen.saldoActual = redondear2(Number(cuentaOrigen.saldoActual) - montoEnOrigen)
          await cuentaOrigen.save({ transaction: t })
        } else if (mov.tipo === 'gasto') {
          cuentaOrigen.saldoActual = redondear2(Number(cuentaOrigen.saldoActual) + montoEnOrigen)
          await cuentaOrigen.save({ transaction: t })
        } else if (mov.tipo === 'transferencia') {
          cuentaOrigen.saldoActual = redondear2(Number(cuentaOrigen.saldoActual) + montoEnOrigen)
          await cuentaOrigen.save({ transaction: t })

          if (mov.cuentaDestinoId) {
            const cuentaDestino = await CuentaFinanza.findOne({
              where: { id: mov.cuentaDestinoId, usuarioId: sesion.id },
              transaction: t
            })
            if (cuentaDestino) {
              const montoEnDestino = convertirAMonedaCuenta(
                Number(mov.montoOriginal),
                mov.monedaOriginal,
                cuentaDestino.moneda,
                Number(mov.tasaBcv)
              )
              cuentaDestino.saldoActual = redondear2(Number(cuentaDestino.saldoActual) - montoEnDestino)
              await cuentaDestino.save({ transaction: t })
            }
          }
        }
      }
    }

    await mov.destroy({ transaction: t })
  })

  return {
    mensaje: 'Movimiento eliminado y saldo revertido correctamente.'
  }
})
