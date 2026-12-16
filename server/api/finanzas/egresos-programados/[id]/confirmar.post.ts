import { PagoEgresoProgramado, EgresoFijo, CuentaFinanza, MovimientoFinanza } from '../../../../models'
import { sequelize } from '../../../../utils/db'
import { esquemaConfirmarPagoEgreso } from '../../../../utils/esquemasZod'
import { obtenerTasaBcvActual, calcularMontosBimoneda, convertirAMonedaCuenta, redondear2 } from '../../../../utils/tasaBcv'
import { obtenerFechaHoyVenezuela } from '../../../../utils/programacionFinanzas'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const pagoId = Number(getRouterParam(event, 'id'))
  if (!pagoId || isNaN(pagoId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID de pago inválido' })
  }

  const cuerpo = (await readBody(event).catch(() => ({}))) || {}
  const validacion = esquemaConfirmarPagoEgreso.safeParse(cuerpo)
  if (!validacion.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validacion.error.errors[0]?.message || 'Datos inválidos'
    })
  }

  const pago = await PagoEgresoProgramado.findOne({
    where: { id: pagoId, usuarioId: sesion.id },
    include: [{ model: EgresoFijo, as: 'egresoFijo' }]
  })

  if (!pago) {
    throw createError({ statusCode: 404, statusMessage: 'Pago programado no encontrado' })
  }

  if (pago.estado === 'pagado') {
    throw createError({ statusCode: 409, statusMessage: 'Este egreso ya fue marcado como descontado' })
  }

  const egresoFijo = (pago as any).egresoFijo as EgresoFijo
  if (!egresoFijo) {
    throw createError({ statusCode: 404, statusMessage: 'Egreso fijo asociado no encontrado' })
  }

  const cuentaId = validacion.data.cuentaId || egresoFijo.cuentaId
  const cuenta = await CuentaFinanza.findOne({
    where: { id: cuentaId, usuarioId: sesion.id }
  })
  if (!cuenta) {
    throw createError({ statusCode: 404, statusMessage: 'Cuenta no encontrada' })
  }

  const montoOriginal = validacion.data.montoPagado ?? Number(egresoFijo.montoEstimado)
  const monedaOriginal = egresoFijo.moneda
  const tasa = await obtenerTasaBcvActual()
  const { montoUsd, montoVes } = calcularMontosBimoneda(montoOriginal, monedaOriginal, tasa.valorBsPorUsd)
  const descuentoCuenta = convertirAMonedaCuenta(montoOriginal, monedaOriginal, cuenta.moneda, tasa.valorBsPorUsd)
  const fechaPagada = validacion.data.fechaPagada || obtenerFechaHoyVenezuela()

  const movimiento = await sequelize.transaction(async (t) => {
    pago.estado = 'pagado'
    pago.fechaPagada = fechaPagada
    pago.montoPagado = montoOriginal
    await pago.save({ transaction: t })

    cuenta.saldoActual = redondear2(Number(cuenta.saldoActual) - descuentoCuenta)
    await cuenta.save({ transaction: t })

    return await MovimientoFinanza.create(
      {
        usuarioId: sesion.id,
        cuentaId: cuenta.id,
        cuentaDestinoId: null,
        categoriaId: egresoFijo.categoriaId || null,
        tipo: 'gasto',
        montoOriginal,
        monedaOriginal,
        tasaBcv: tasa.valorBsPorUsd,
        montoUsd,
        montoVes,
        descripcion: validacion.data.nota?.trim() || `${egresoFijo.titulo} (${pago.fechaEsperada})`,
        origen: 'web',
        estadoTelegram: 'confirmado',
        fechaMovimiento: new Date()
      },
      { transaction: t }
    )
  })

  return {
    mensaje: '¡Egreso marcado como descontado! ✅',
    pago,
    movimiento
  }
})
