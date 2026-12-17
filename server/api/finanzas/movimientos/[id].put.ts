import { MovimientoFinanza, CuentaFinanza, CategoriaFinanza } from '../../../models'
import { sequelize } from '../../../utils/db'
import { esquemaCrearMovimientoFinanza } from '../../../utils/esquemasZod'
import {
  calcularMontosBimoneda,
  convertirAMonedaCuenta,
  redondear2
} from '../../../utils/tasaBcv'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const id = Number(getRouterParam(event, 'id'))
  if (!id || isNaN(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID de movimiento inválido' })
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

  const movimientoActualizado = await sequelize.transaction(async (t) => {
    const mov = await MovimientoFinanza.findOne({
      where: { id, usuarioId: sesion.id },
      transaction: t
    })
    if (!mov) {
      throw createError({ statusCode: 404, statusMessage: 'Movimiento no encontrado' })
    }

    const tasaCongelada = Number(mov.tasaBcv) || 1

    // 1. Revertir efecto anterior si estaba confirmado
    if (mov.estadoTelegram === 'confirmado' && mov.cuentaId) {
      const cuentaAntOrigen = await CuentaFinanza.findOne({
        where: { id: mov.cuentaId, usuarioId: sesion.id },
        transaction: t
      })

      if (cuentaAntOrigen) {
        const deltaAntOrigen = convertirAMonedaCuenta(
          Number(mov.montoOriginal),
          mov.monedaOriginal,
          cuentaAntOrigen.moneda,
          tasaCongelada
        )

        if (mov.tipo === 'ingreso') {
          cuentaAntOrigen.saldoActual = redondear2(Number(cuentaAntOrigen.saldoActual) - deltaAntOrigen)
          await cuentaAntOrigen.save({ transaction: t })
        } else if (mov.tipo === 'gasto') {
          cuentaAntOrigen.saldoActual = redondear2(Number(cuentaAntOrigen.saldoActual) + deltaAntOrigen)
          await cuentaAntOrigen.save({ transaction: t })
        } else if (mov.tipo === 'transferencia') {
          cuentaAntOrigen.saldoActual = redondear2(Number(cuentaAntOrigen.saldoActual) + deltaAntOrigen)
          await cuentaAntOrigen.save({ transaction: t })

          if (mov.cuentaDestinoId) {
            const cuentaAntDestino = await CuentaFinanza.findOne({
              where: { id: mov.cuentaDestinoId, usuarioId: sesion.id },
              transaction: t
            })
            if (cuentaAntDestino) {
              const deltaAntDestino = convertirAMonedaCuenta(
                Number(mov.montoOriginal),
                mov.monedaOriginal,
                cuentaAntDestino.moneda,
                tasaCongelada
              )
              cuentaAntDestino.saldoActual = redondear2(Number(cuentaAntDestino.saldoActual) - deltaAntDestino)
              await cuentaAntDestino.save({ transaction: t })
            }
          }
        }
      }
    }

    // 2. Validar nuevas cuentas / categoría
    const cuentaNuevaOrigen = await CuentaFinanza.findOne({
      where: { id: datos.cuentaId, usuarioId: sesion.id, activa: true },
      transaction: t
    })
    if (!cuentaNuevaOrigen) {
      throw createError({ statusCode: 404, statusMessage: 'La cuenta seleccionada no existe' })
    }

    let cuentaNuevaDestino: CuentaFinanza | null = null
    if (datos.tipo === 'transferencia') {
      cuentaNuevaDestino = await CuentaFinanza.findOne({
        where: { id: datos.cuentaDestinoId!, usuarioId: sesion.id, activa: true },
        transaction: t
      })
      if (!cuentaNuevaDestino) {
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

    // 3. Aplicar nuevo efecto en cuentas
    const montoNuevoEnOrigen = convertirAMonedaCuenta(
      datos.montoOriginal,
      datos.monedaOriginal,
      cuentaNuevaOrigen.moneda,
      tasaCongelada
    )

    if (datos.tipo === 'ingreso') {
      cuentaNuevaOrigen.saldoActual = redondear2(Number(cuentaNuevaOrigen.saldoActual) + montoNuevoEnOrigen)
      await cuentaNuevaOrigen.save({ transaction: t })
    } else if (datos.tipo === 'gasto') {
      cuentaNuevaOrigen.saldoActual = redondear2(Number(cuentaNuevaOrigen.saldoActual) - montoNuevoEnOrigen)
      await cuentaNuevaOrigen.save({ transaction: t })
    } else if (datos.tipo === 'transferencia' && cuentaNuevaDestino) {
      const montoNuevoEnDestino = convertirAMonedaCuenta(
        datos.montoOriginal,
        datos.monedaOriginal,
        cuentaNuevaDestino.moneda,
        tasaCongelada
      )
      cuentaNuevaOrigen.saldoActual = redondear2(Number(cuentaNuevaOrigen.saldoActual) - montoNuevoEnOrigen)
      cuentaNuevaDestino.saldoActual = redondear2(Number(cuentaNuevaDestino.saldoActual) + montoNuevoEnDestino)
      await cuentaNuevaOrigen.save({ transaction: t })
      await cuentaNuevaDestino.save({ transaction: t })
    }

    // 4. Actualizar movimiento manteniendo la tasa BCV histórica del día
    const { montoUsd, montoVes } = calcularMontosBimoneda(
      datos.montoOriginal,
      datos.monedaOriginal,
      tasaCongelada
    )

    mov.cuentaId = cuentaNuevaOrigen.id
    mov.cuentaDestinoId = cuentaNuevaDestino ? cuentaNuevaDestino.id : null
    mov.categoriaId = datos.tipo === 'transferencia' ? null : (datos.categoriaId || null)
    mov.tipo = datos.tipo
    mov.montoOriginal = redondear2(datos.montoOriginal)
    mov.monedaOriginal = datos.monedaOriginal
    mov.montoUsd = montoUsd
    mov.montoVes = montoVes
    mov.descripcion = datos.descripcion.trim()
    mov.referencia = datos.referencia?.trim() || null
    mov.banco = datos.banco?.trim() || null
    mov.estadoTelegram = 'confirmado'

    if (datos.fechaMovimiento) {
      const f = new Date(datos.fechaMovimiento)
      if (!isNaN(f.getTime())) mov.fechaMovimiento = f
    }

    await mov.save({ transaction: t })
    return mov
  })

  return {
    mensaje: '¡Movimiento actualizado y saldo ajustado!',
    movimiento: movimientoActualizado
  }
})
