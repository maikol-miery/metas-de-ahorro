import { Op } from 'sequelize'
import {
  Usuario,
  CuentaFinanza,
  CategoriaFinanza,
  IngresoFijo,
  CobroProgramado,
  EgresoFijo,
  PagoEgresoProgramado,
  MovimientoFinanza,
  ItemCompraPendiente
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
    egresosFijos,
    comprasPendientes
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
      attributes: ['tipo', 'categoriaId', 'montoUsd', 'montoVes']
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
    }),
    ItemCompraPendiente.findAll({
      where: { usuarioId: sesion.id, estado: 'pendiente' },
      attributes: ['id', 'precioEstimado', 'moneda']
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

  const mapaCategorias = new Map<
    string,
    {
      categoriaId: number | null
      nombre: string
      icono: string
      color: string
      tipo: 'ingreso' | 'gasto'
      totalUsd: number
      totalVes: number
      cantidad: number
    }
  >()

  const categoriasPorId = new Map<number, CategoriaFinanza>()
  for (const cat of categorias) {
    categoriasPorId.set(cat.id, cat)
  }

  for (const m of movimientosMes) {
    const tipoMov = m.tipo as 'ingreso' | 'gasto'
    const mUsd = Number(m.montoUsd)
    const mVes = Number(m.montoVes)

    if (tipoMov === 'ingreso') {
      ingresosMesUsd += mUsd
      ingresosMesVes += mVes
    } else if (tipoMov === 'gasto') {
      gastosMesUsd += mUsd
      gastosMesVes += mVes
    }

    const catObj = m.categoriaId ? categoriasPorId.get(m.categoriaId) : null
    const clave = `${tipoMov}:${catObj ? catObj.id : 'sin'}`
    if (!mapaCategorias.has(clave)) {
      mapaCategorias.set(clave, {
        categoriaId: catObj ? catObj.id : null,
        nombre: catObj ? catObj.nombre : 'Sin categoría',
        icono: catObj ? catObj.icono : '🏷️',
        color: catObj ? catObj.color : '#64748B',
        tipo: tipoMov,
        totalUsd: 0,
        totalVes: 0,
        cantidad: 0
      })
    }
    const acum = mapaCategorias.get(clave)!
    acum.totalUsd = redondear2(acum.totalUsd + mUsd)
    acum.totalVes = redondear2(acum.totalVes + mVes)
    acum.cantidad += 1
  }

  const desgloseCategorias = Array.from(mapaCategorias.values())
    .map((item) => {
      const baseTotal = item.tipo === 'gasto' ? gastosMesUsd : ingresosMesUsd
      const porcentaje = baseTotal > 0 ? Math.min(100, Math.round((item.totalUsd / baseTotal) * 100)) : 0
      return { ...item, porcentaje }
    })
    .sort((a, b) => b.totalUsd - a.totalUsd)

  let totalComprasPendienteUsd = 0
  for (const comp of comprasPendientes) {
    if (comp.precioEstimado !== null && comp.precioEstimado !== undefined) {
      const p = Number(comp.precioEstimado)
      totalComprasPendienteUsd += comp.moneda === 'VES' ? (tasaValor > 0 ? p / tasaValor : 0) : p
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
    desgloseCategorias,
    comprasResumen: {
      cantidadPendientes: comprasPendientes.length,
      totalEstimadoUsd: redondear2(totalComprasPendienteUsd),
      totalEstimadoVes: redondear2(totalComprasPendienteUsd * tasaValor)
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
