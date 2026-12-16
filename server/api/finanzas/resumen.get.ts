import { Op } from 'sequelize'
import {
  Usuario,
  CuentaFinanza,
  CategoriaFinanza,
  IngresoFijo,
  CobroProgramado,
  EgresoFijo,
  PagoEgresoProgramado,
  MovimientoFinanza
} from '../../models'
import { obtenerTasaBcvActual, redondear2 } from '../../utils/tasaBcv'
import { sincronizarProgramacionesUsuario, obtenerFechaHoyVenezuela } from '../../utils/programacionFinanzas'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  await sincronizarProgramacionesUsuario(sesion.id)

  const hoyStr = obtenerFechaHoyVenezuela()
  const [anioStr, mesStr] = hoyStr.split('-')
  const inicioMes = new Date(Date.UTC(Number(anioStr), Number(mesStr) - 1, 1, 4, 0, 0))

  const [
    usuario,
    tasa,
    cuentas,
    categorias,
    movimientosMes,
    cobrosPendientes,
    pagosPendientes,
    ingresosFijos,
    egresosFijos
  ] = await Promise.all([
    Usuario.findByPk(sesion.id, {
      attributes: ['id', 'telegramChatId', 'codigoVinculacionTelegram']
    }),
    obtenerTasaBcvActual(),
    CuentaFinanza.findAll({
      where: { usuarioId: sesion.id, activa: true },
      order: [
        ['esPrincipal', 'DESC'],
        ['createdAt', 'ASC']
      ]
    }),
    CategoriaFinanza.findAll({
      where: { usuarioId: sesion.id, activa: true },
      order: [
        ['tipo', 'ASC'],
        ['nombre', 'ASC']
      ]
    }),
    MovimientoFinanza.findAll({
      where: {
        usuarioId: sesion.id,
        estadoTelegram: 'confirmado',
        tipo: { [Op.in]: ['ingreso', 'gasto'] },
        fechaMovimiento: { [Op.gte]: inicioMes }
      },
      attributes: ['tipo', 'montoUsd', 'montoVes']
    }),
    CobroProgramado.findAll({
      where: { usuarioId: sesion.id, estado: ['pendiente', 'atrasado'] },
      include: [
        {
          model: IngresoFijo,
          as: 'ingresoFijo',
          include: [
            { model: CuentaFinanza, as: 'cuenta', attributes: ['id', 'nombre', 'moneda', 'icono', 'color'] },
            { model: CategoriaFinanza, as: 'categoria', attributes: ['id', 'nombre', 'icono', 'color'] }
          ]
        }
      ],
      order: [['fechaEsperada', 'ASC']]
    }),
    PagoEgresoProgramado.findAll({
      where: { usuarioId: sesion.id, estado: 'pendiente' },
      include: [
        {
          model: EgresoFijo,
          as: 'egresoFijo',
          include: [
            { model: CuentaFinanza, as: 'cuenta', attributes: ['id', 'nombre', 'moneda', 'icono', 'color'] },
            { model: CategoriaFinanza, as: 'categoria', attributes: ['id', 'nombre', 'icono', 'color'] }
          ]
        }
      ],
      order: [['fechaEsperada', 'ASC']]
    }),
    IngresoFijo.findAll({
      where: { usuarioId: sesion.id, activo: true },
      include: [
        { model: CuentaFinanza, as: 'cuenta', attributes: ['id', 'nombre', 'moneda', 'icono', 'color'] },
        { model: CategoriaFinanza, as: 'categoria', attributes: ['id', 'nombre', 'icono', 'color'] }
      ],
      order: [['createdAt', 'DESC']]
    }),
    EgresoFijo.findAll({
      where: { usuarioId: sesion.id, activo: true },
      include: [
        { model: CuentaFinanza, as: 'cuenta', attributes: ['id', 'nombre', 'moneda', 'icono', 'color'] },
        { model: CategoriaFinanza, as: 'categoria', attributes: ['id', 'nombre', 'icono', 'color'] }
      ],
      order: [['createdAt', 'DESC']]
    })
  ])

  const tasaValor = tasa.valorBsPorUsd

  // Recalcular en tiempo real los saldos de cada cuenta usando la tasa BCV de HOY
  let balanceTotalUsdHoy = 0
  let balanceTotalVesHoy = 0

  const cuentasConEquivalente = cuentas.map((c) => {
    const saldo = Number(c.saldoActual)
    const equivalenteUsdHoy =
      c.moneda === 'VES'
        ? tasaValor > 0
          ? redondear2(saldo / tasaValor)
          : 0
        : redondear2(saldo)
    const equivalenteVesHoy =
      c.moneda === 'VES'
        ? redondear2(saldo)
        : redondear2(saldo * tasaValor)

    balanceTotalUsdHoy += equivalenteUsdHoy
    balanceTotalVesHoy += equivalenteVesHoy

    return {
      ...c.toJSON(),
      saldoActual: saldo,
      equivalenteUsdHoy,
      equivalenteVesHoy
    }
  })

  // Estadísticas del mes (excluyendo transferencias entre cuentas propias)
  let ingresosMesUsd = 0
  let ingresosMesVes = 0
  let gastosMesUsd = 0
  let gastosMesVes = 0

  for (const m of movimientosMes) {
    if (m.tipo === 'ingreso') {
      ingresosMesUsd += Number(m.montoUsd)
      ingresosMesVes += Number(m.montoVes)
    } else if (m.tipo === 'gasto') {
      gastosMesUsd += Number(m.montoUsd)
      gastosMesVes += Number(m.montoVes)
    }
  }

  return {
    tasa,
    balanceTotalUsdHoy: redondear2(balanceTotalUsdHoy),
    balanceTotalVesHoy: redondear2(balanceTotalVesHoy),
    estadisticasMes: {
      ingresosUsd: redondear2(ingresosMesUsd),
      ingresosVes: redondear2(ingresosMesVes),
      gastosUsd: redondear2(gastosMesUsd),
      gastosVes: redondear2(gastosMesVes),
      netoUsd: redondear2(ingresosMesUsd - gastosMesUsd)
    },
    cuentas: cuentasConEquivalente,
    categorias,
    cobrosPendientes,
    pagosPendientes,
    ingresosFijos,
    egresosFijos,
    telegram: {
      vinculado: !!usuario?.telegramChatId,
      codigoVinculacion: usuario?.codigoVinculacionTelegram || null
    }
  }
})
