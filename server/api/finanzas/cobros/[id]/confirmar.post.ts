import { CobroProgramado, IngresoFijo, CuentaFinanza, MovimientoFinanza } from '../../../../models'
import { sequelize } from '../../../../utils/db'
import { esquemaConfirmarCobro } from '../../../../utils/esquemasZod'
import { obtenerTasaBcvActual, calcularMontosBimoneda, convertirAMonedaCuenta, redondear2 } from '../../../../utils/tasaBcv'
import { obtenerFechaHoyVenezuela } from '../../../../utils/programacionFinanzas'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const cobroId = Number(getRouterParam(event, 'id'))
  if (!cobroId || isNaN(cobroId)) {
    throw createError({ statusCode: 400, statusMessage: 'ID de cobro inválido' })
  }

  const cuerpo = (await readBody(event).catch(() => ({}))) || {}
  const validacion = esquemaConfirmarCobro.safeParse(cuerpo)
  if (!validacion.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validacion.error.errors[0]?.message || 'Datos inválidos'
    })
  }

  const cobro = await CobroProgramado.findOne({
    where: { id: cobroId, usuarioId: sesion.id },
    include: [{ model: IngresoFijo, as: 'ingresoFijo' }]
  })

  if (!cobro) {
    throw createError({ statusCode: 404, statusMessage: 'Cobro programado no encontrado' })
  }

  if (cobro.estado === 'recibido') {
    throw createError({ statusCode: 409, statusMessage: 'Este cobro ya fue confirmado anteriormente' })
  }

  const ingresoFijo = (cobro as any).ingresoFijo as IngresoFijo
  if (!ingresoFijo) {
    throw createError({ statusCode: 404, statusMessage: 'Ingreso fijo asociado no encontrado' })
  }

  const cuentaDestinoId = validacion.data.cuentaId || ingresoFijo.cuentaId
  const cuenta = await CuentaFinanza.findOne({
    where: { id: cuentaDestinoId, usuarioId: sesion.id }
  })
  if (!cuenta) {
    throw createError({ statusCode: 404, statusMessage: 'Cuenta destino no encontrada' })
  }

  const montoOriginal = validacion.data.montoRecibido ?? Number(ingresoFijo.montoEsperado)
  const monedaOriginal = ingresoFijo.moneda
  const tasa = await obtenerTasaBcvActual()
  const { montoUsd, montoVes } = calcularMontosBimoneda(montoOriginal, monedaOriginal, tasa.valorBsPorUsd)
  const incrementoCuenta = convertirAMonedaCuenta(montoOriginal, monedaOriginal, cuenta.moneda, tasa.valorBsPorUsd)
  const fechaRecibida = validacion.data.fechaRecibida || obtenerFechaHoyVenezuela()

  const movimiento = await sequelize.transaction(async (t) => {
    cobro.estado = 'recibido'
    cobro.fechaRecibida = fechaRecibida
    cobro.montoRecibido = montoOriginal
    await cobro.save({ transaction: t })

    cuenta.saldoActual = redondear2(Number(cuenta.saldoActual) + incrementoCuenta)
    await cuenta.save({ transaction: t })

    return await MovimientoFinanza.create(
      {
        usuarioId: sesion.id,
        cuentaId: cuenta.id,
        cuentaDestinoId: null,
        categoriaId: ingresoFijo.categoriaId || null,
        tipo: 'ingreso',
        montoOriginal,
        monedaOriginal,
        tasaBcv: tasa.valorBsPorUsd,
        montoUsd,
        montoVes,
        descripcion: validacion.data.nota?.trim() || `${ingresoFijo.titulo} (${cobro.fechaEsperada})`,
        origen: 'web',
        estadoTelegram: 'confirmado',
        fechaMovimiento: new Date()
      },
      { transaction: t }
    )
  })

  return {
    mensaje: '¡Ingreso recibido y sumado a tu cuenta! ✅',
    cobro,
    movimiento
  }
})
