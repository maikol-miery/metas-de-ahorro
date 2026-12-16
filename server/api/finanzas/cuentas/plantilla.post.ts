import { CuentaFinanza } from '../../../models'

const CUENTAS_SUGERIDAS = [
  {
    nombre: 'Banco de Venezuela',
    proposito: 'Pago Móvil y gastos diarios',
    moneda: 'VES' as const,
    saldoActual: 0,
    icono: '🏦',
    color: '#E11D48',
    esPrincipal: true
  },
  {
    nombre: 'BBVA Provincial',
    proposito: 'Transporte y comisiones',
    moneda: 'VES' as const,
    saldoActual: 0,
    icono: '💳',
    color: '#3B82F6',
    esPrincipal: false
  },
  {
    nombre: 'Binance',
    proposito: 'Ahorros y resguardo en USDT',
    moneda: 'USDT' as const,
    saldoActual: 0,
    icono: '🟡',
    color: '#E6A823',
    esPrincipal: false
  },
  {
    nombre: 'Efectivo USD',
    proposito: 'Billetes en mano',
    moneda: 'USD' as const,
    saldoActual: 0,
    icono: '💵',
    color: '#90AD2E',
    esPrincipal: false
  }
]

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const existentes = await CuentaFinanza.findAll({
    where: { usuarioId: sesion.id, activa: true },
    attributes: ['nombre']
  })
  const nombresExistentes = new Set(existentes.map((c) => c.nombre.toLowerCase()))

  const porCrear = CUENTAS_SUGERIDAS.filter(
    (s) => !nombresExistentes.has(s.nombre.toLowerCase())
  ).map((s) => ({
    ...s,
    usuarioId: sesion.id,
    esPrincipal: existentes.length === 0 && s.esPrincipal,
    activa: true
  }))

  if (porCrear.length === 0) {
    return {
      mensaje: 'Ya tienes cuentas con esos nombres registradas.',
      creadas: 0
    }
  }

  const creadas = await CuentaFinanza.bulkCreate(porCrear)
  return {
    mensaje: `¡Se cargaron ${creadas.length} cuentas sugeridas! Puedes editarlas a tu gusto.`,
    creadas: creadas.length,
    cuentas: creadas
  }
})
