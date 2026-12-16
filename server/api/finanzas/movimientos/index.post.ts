import { MovimientoFinanza, CuentaFinanza, CategoriaFinanza } from '../../../models'
import { sequelize } from '../../../utils/db'
import { esquemaCrearMovimientoFinanza } from '../../../utils/esquemasZod'
import { obtenerTasaBcvActual, calcularMontosBimoneda, convertirAMonedaCuenta, redondear2 } from '../../../utils/tasaBcv'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const cuerpo = await readBody(event)
  const validacion = esquemaCrearMovimientoFinanza.safeParse(cuerpo)
  if (!validacion.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validacion.error.errors[0]?.message || 'Datos del movimiento inválidos'
    })
  }

  const datos = validacion.data
  const tasa = await obtenerTasaBcvActual()
  const { montoUsd, montoVes } = calcularMontosBimoneda(
    datos.montoOriginal,
    datos.monedaOriginal,
    tasa.valorBsPorUsd
  )

  const fechaMovimiento = datos.fechaMovimiento ? new Date(datos.fechaMovimiento) : new Date()
  const fechaValida = isNaN(fechaMovimiento.getTime()) ? new Date() : fechaMovimiento

  const movimiento = await sequelize.transaction(async (t) => {
    const cuentaOrigen = await CuentaFinanza.findOne({
      where: { id: datos.cuentaId, usuarioId: sesion.id, activa: true },
      transaction: t
    })
    if (!cuentaOrigen) {
      throw createError({ statusCode: 404, statusMessage: 'La cuenta seleccionada no existe' })
    }

    let cuentaDestino: CuentaFinanza | null = null
    if (datos.tipo === 'transferencia') {
      cuentaDestino = await CuentaFinanza.findOne({
        where: { id: datos.cuentaDestinoId!, usuarioId: sesion.id, activa: true },
        transaction: t
      })
      if (!cuentaDestino) {
        throw createError({ statusCode: 404, statusMessage: 'La cuenta destino no existe' })
      }
    }

    if (datos.categoriaId && datos.tipo !== 'transferencia') {
      const cat = await CategoriaFinanza.findOne({
        where: { id: datos.categoriaId, usuarioId: sesion.id, activa: true },
        transaction: t
      })
      if (!cat) {
        throw createError({ statusCode: 404, statusMessage: 'La categoría seleccionada no existe' })
      }
    }

    // Actualizar saldos en moneda nativa de cada cuenta
    const montoEnOrigen = convertirAMonedaCuenta(
      datos.montoOriginal,
      datos.monedaOriginal,
      cuentaOrigen.moneda,
      tasa.valorBsPorUsd
    )

    if (datos.tipo === 'ingreso') {
      cuentaOrigen.saldoActual = redondear2(Number(cuentaOrigen.saldoActual) + montoEnOrigen)
      await cuentaOrigen.save({ transaction: t })
    } else if (datos.tipo === 'gasto') {
      cuentaOrigen.saldoActual = redondear2(Number(cuentaOrigen.saldoActual) - montoEnOrigen)
      await cuentaOrigen.save({ transaction: t })
    } else if (datos.tipo === 'transferencia' && cuentaDestino) {
      const montoEnDestino = convertirAMonedaCuenta(
        datos.montoOriginal,
        datos.monedaOriginal,
        cuentaDestino.moneda,
        tasa.valorBsPorUsd
      )
      cuentaOrigen.saldoActual = redondear2(Number(cuentaOrigen.saldoActual) - montoEnOrigen)
      cuentaDestino.saldoActual = redondear2(Number(cuentaDestino.saldoActual) + montoEnDestino)
      await cuentaOrigen.save({ transaction: t })
      await cuentaDestino.save({ transaction: t })
    }

    // Congelar tasaBcv, montoUsd y montoVes para auditoría histórica
    return await MovimientoFinanza.create(
      {
        usuarioId: sesion.id,
        cuentaId: cuentaOrigen.id,
        cuentaDestinoId: cuentaDestino ? cuentaDestino.id : null,
        categoriaId: datos.tipo === 'transferencia' ? null : (datos.categoriaId || null),
        tipo: datos.tipo,
        montoOriginal: redondear2(datos.montoOriginal),
        monedaOriginal: datos.monedaOriginal,
        tasaBcv: tasa.valorBsPorUsd,
        montoUsd,
        montoVes,
        descripcion: datos.descripcion.trim(),
        referencia: datos.referencia?.trim() || null,
        banco: datos.banco?.trim() || null,
        origen: 'web',
        comprobanteUrl: datos.comprobanteUrl || null,
        estadoTelegram: 'confirmado',
        fechaMovimiento: fechaValida
      },
      { transaction: t }
    )
  })

  return {
    mensaje:
      datos.tipo === 'ingreso'
        ? '¡Ingreso registrado!'
        : datos.tipo === 'gasto'
          ? '¡Gasto registrado!'
          : '¡Transferencia realizada!',
    movimiento
  }
})
