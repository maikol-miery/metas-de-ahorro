import { ItemCompraPendiente, CuentaFinanza, MovimientoFinanza } from '../../../../models'
import { sequelize } from '../../../../utils/db'
import { esquemaComprarItemPendiente } from '../../../../utils/esquemasZod'
import {
  obtenerTasaBcvActual,
  calcularMontosBimoneda,
  convertirAMonedaCuenta,
  redondear2
} from '../../../../utils/tasaBcv'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const id = Number(getRouterParam(event, 'id'))
  if (!id || isNaN(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID inválido' })
  }

  const cuerpo = (await readBody(event).catch(() => ({}))) || {}
  const validacion = esquemaComprarItemPendiente.safeParse(cuerpo)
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

  const { registrarGasto, cuentaId, montoPagado, monedaPagada } = validacion.data

  if (registrarGasto) {
    const montoFinal = montoPagado ?? item.precioEstimado
    if (!montoFinal || montoFinal <= 0) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Indica el monto pagado para poder descontarlo de la cuenta'
      })
    }
    if (!cuentaId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Selecciona la cuenta donde se pagó la compra'
      })
    }

    const tasa = await obtenerTasaBcvActual()
    const monedaOp = monedaPagada || item.moneda || 'USD'
    const { montoUsd, montoVes } = calcularMontosBimoneda(montoFinal, monedaOp, tasa.valorBsPorUsd)

    await sequelize.transaction(async (t) => {
      const cuenta = await CuentaFinanza.findOne({
        where: { id: cuentaId, usuarioId: sesion.id, activa: true },
        transaction: t
      })
      if (!cuenta) {
        throw createError({ statusCode: 404, statusMessage: 'La cuenta seleccionada no existe' })
      }

      const descuento = convertirAMonedaCuenta(montoFinal, monedaOp, cuenta.moneda, tasa.valorBsPorUsd)
      cuenta.saldoActual = redondear2(Number(cuenta.saldoActual) - descuento)
      await cuenta.save({ transaction: t })

      await MovimientoFinanza.create(
        {
          usuarioId: sesion.id,
          cuentaId: cuenta.id,
          cuentaDestinoId: null,
          categoriaId: item.categoriaId || null,
          tipo: 'gasto',
          montoOriginal: redondear2(montoFinal),
          monedaOriginal: monedaOp,
          tasaBcv: tasa.valorBsPorUsd,
          montoUsd,
          montoVes,
          descripcion: `Compra: ${item.titulo}`,
          origen: 'web',
          estadoTelegram: 'confirmado',
          fechaMovimiento: new Date()
        },
        { transaction: t }
      )

      item.estado = 'comprado'
      item.fechaComprado = new Date()
      if (!item.precioEstimado) {
        item.precioEstimado = redondear2(montoFinal)
      }
      await item.save({ transaction: t })
    })

    return {
      mensaje: '¡Compra marcada y descontada de tu cuenta! ✅',
      compra: item
    }
  }

  item.estado = 'comprado'
  item.fechaComprado = new Date()
  await item.save()

  return {
    mensaje: '¡Compra marcada como realizada! ✅',
    compra: item
  }
})
