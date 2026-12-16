import { Op } from 'sequelize'
import { IngresoFijo, CobroProgramado, EgresoFijo, PagoEgresoProgramado } from '../models'

/**
 * Retorna la fecha actual en zona horaria de Venezuela (UTC-4) como YYYY-MM-DD.
 */
export function obtenerFechaHoyVenezuela(): string {
  const ahora = new Date()
  const venMs = ahora.getTime() - 4 * 60 * 60 * 1000
  const fechaVen = new Date(venMs)
  const anio = fechaVen.getUTCFullYear()
  const mes = String(fechaVen.getUTCMonth() + 1).padStart(2, '0')
  const dia = String(fechaVen.getUTCDate()).padStart(2, '0')
  return `${anio}-${mes}-${dia}`
}

function formatearFecha(anio: number, mes1a12: number, dia: number): string {
  const ultimoDiaMes = new Date(Date.UTC(anio, mes1a12, 0)).getUTCDate()
  const diaValido = Math.max(1, Math.min(dia, ultimoDiaMes))
  return `${anio}-${String(mes1a12).padStart(2, '0')}-${String(diaValido).padStart(2, '0')}`
}

/**
 * Genera automáticamente los cobros y pagos programados del ciclo actual para el usuario
 * y marca como 'atrasado' aquellos cobros pendientes cuya fecha esperada ya pasó.
 */
export async function sincronizarProgramacionesUsuario(usuarioId: number): Promise<void> {
  const hoyStr = obtenerFechaHoyVenezuela()
  const [anioStr, mesStr, diaStr] = hoyStr.split('-')
  const anio = Number(anioStr)
  const mes = Number(mesStr)
  const diaHoy = Number(diaStr)

  // 1. Marcar como atrasados cobros pendientes vencidos
  await CobroProgramado.update(
    { estado: 'atrasado' },
    {
      where: {
        usuarioId,
        estado: 'pendiente',
        fechaEsperada: { [Op.lt]: hoyStr }
      }
    }
  )

  // 2. Generar cobros programados del periodo actual para cada IngresoFijo activo
  const ingresosActivos = await IngresoFijo.findAll({
    where: { usuarioId, activo: true }
  })

  for (const ingreso of ingresosActivos) {
    const fechasEsperadas: string[] = []

    if (ingreso.frecuencia === 'mensual') {
      fechasEsperadas.push(formatearFecha(anio, mes, ingreso.diaEsperado))
    } else if (ingreso.frecuencia === 'quincenal') {
      const diaBase = Math.min(Math.max(1, ingreso.diaEsperado), 31)
      if (diaBase <= 15) {
        fechasEsperadas.push(formatearFecha(anio, mes, diaBase))
        fechasEsperadas.push(formatearFecha(anio, mes, diaBase + 15))
      } else {
        fechasEsperadas.push(formatearFecha(anio, mes, Math.max(1, diaBase - 15)))
        fechasEsperadas.push(formatearFecha(anio, mes, diaBase))
      }
    } else if (ingreso.frecuencia === 'semanal') {
      // diaEsperado 1 (Lunes) a 7 (Domingo)
      const fechaBase = new Date(Date.UTC(anio, mes - 1, diaHoy))
      const diaSemanaActual = fechaBase.getUTCDay() === 0 ? 7 : fechaBase.getUTCDay()
      const diaObjetivo = ((ingreso.diaEsperado - 1) % 7) + 1
      const diferencia = diaObjetivo - diaSemanaActual
      const fechaSemana = new Date(fechaBase.getTime() + diferencia * 24 * 60 * 60 * 1000)
      fechasEsperadas.push(
        `${fechaSemana.getUTCFullYear()}-${String(fechaSemana.getUTCMonth() + 1).padStart(2, '0')}-${String(fechaSemana.getUTCDate()).padStart(2, '0')}`
      )
    }

    for (const fechaEsp of fechasEsperadas) {
      const existente = await CobroProgramado.findOne({
        where: { ingresoFijoId: ingreso.id, fechaEsperada: fechaEsp }
      })
      if (!existente) {
        await CobroProgramado.create({
          ingresoFijoId: ingreso.id,
          usuarioId,
          fechaEsperada: fechaEsp,
          estado: fechaEsp < hoyStr ? 'atrasado' : 'pendiente'
        })
      }
    }
  }

  // 3. Generar pagos programados del mes actual para cada EgresoFijo activo
  const egresosActivos = await EgresoFijo.findAll({
    where: { usuarioId, activo: true }
  })

  for (const egreso of egresosActivos) {
    const fechaEsp = formatearFecha(anio, mes, egreso.diaEsperado)
    const existente = await PagoEgresoProgramado.findOne({
      where: { egresoFijoId: egreso.id, fechaEsperada: fechaEsp }
    })
    if (!existente) {
      await PagoEgresoProgramado.create({
        egresoFijoId: egreso.id,
        usuarioId,
        fechaEsperada: fechaEsp,
        estado: 'pendiente'
      })
    }
  }
}
