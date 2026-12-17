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

function obtenerFechaMasDiasVenezuela(dias: number): string {
  const ahora = new Date()
  const venMs = ahora.getTime() - 4 * 60 * 60 * 1000 + dias * 24 * 60 * 60 * 1000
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

const sincronizacionesEnCurso = new Map<number, Promise<void>>()

/**
 * Genera los cobros y pagos programados correspondientes al ciclo actual (sin duplicar
 * ni adelantar quincenas futuras que aún no tocan) y marca atrasados los cobros vencidos.
 */
export async function sincronizarProgramacionesUsuario(usuarioId: number): Promise<void> {
  const enCurso = sincronizacionesEnCurso.get(usuarioId)
  if (enCurso) return enCurso

  const tarea = (async () => {
    try {
      const hoyStr = obtenerFechaHoyVenezuela()
      const limiteProximoStr = obtenerFechaMasDiasVenezuela(2)
      const [anioStr, mesStr, diaStr] = hoyStr.split('-')
      const anio = Number(anioStr)
      const mes = Number(mesStr)
      const diaHoy = Number(diaStr)

      // 1. Marcar como atrasados cobros pendientes cuya fecha esperada ya pasó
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

      // Limpiar cobros futuros lejanos que aún no tocan (evita ver 2 quincenas juntas)
      await CobroProgramado.destroy({
        where: {
          usuarioId,
          estado: 'pendiente',
          fechaEsperada: { [Op.gt]: limiteProximoStr }
        }
      })

      // 2. Generar solo el cobro del ciclo actual (o próximo en <= 2 días) para cada IngresoFijo activo
      const ingresosActivos = await IngresoFijo.findAll({
        where: { usuarioId, activo: true }
      })

      for (const ingreso of ingresosActivos) {
        const candidatas: string[] = []

        if (ingreso.frecuencia === 'mensual') {
          candidatas.push(formatearFecha(anio, mes, ingreso.diaEsperado))
        } else if (ingreso.frecuencia === 'quincenal') {
          const diaBase = Math.min(Math.max(1, ingreso.diaEsperado), 31)
          if (diaBase <= 15) {
            candidatas.push(formatearFecha(anio, mes, diaBase))
            candidatas.push(formatearFecha(anio, mes, diaBase + 15))
          } else {
            candidatas.push(formatearFecha(anio, mes, Math.max(1, diaBase - 15)))
            candidatas.push(formatearFecha(anio, mes, diaBase))
          }
        } else if (ingreso.frecuencia === 'semanal') {
          const fechaBase = new Date(Date.UTC(anio, mes - 1, diaHoy))
          const diaSemanaActual = fechaBase.getUTCDay() === 0 ? 7 : fechaBase.getUTCDay()
          const diaObjetivo = ((ingreso.diaEsperado - 1) % 7) + 1
          const diferencia = diaObjetivo - diaSemanaActual
          const fechaSemana = new Date(fechaBase.getTime() + diferencia * 24 * 60 * 60 * 1000)
          candidatas.push(
            `${fechaSemana.getUTCFullYear()}-${String(fechaSemana.getUTCMonth() + 1).padStart(2, '0')}-${String(fechaSemana.getUTCDate()).padStart(2, '0')}`
          )
        }

        // Solo programar fechas que ya llegaron o están dentro de los próximos 2 días
        for (const fechaEsp of candidatas) {
          if (fechaEsp > limiteProximoStr) continue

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

      // 3. Limpiar pagos de egresos futuros lejanos que aún no tocan
      await PagoEgresoProgramado.destroy({
        where: {
          usuarioId,
          estado: 'pendiente',
          fechaEsperada: { [Op.gt]: limiteProximoStr }
        }
      })

      // 4. Generar pagos programados del mes actual si ya toca o falta <= 2 días
      const egresosActivos = await EgresoFijo.findAll({
        where: { usuarioId, activo: true }
      })

      for (const egreso of egresosActivos) {
        const fechaEsp = formatearFecha(anio, mes, egreso.diaEsperado)
        if (fechaEsp > limiteProximoStr) continue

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
    } finally {
      sincronizacionesEnCurso.delete(usuarioId)
    }
  })()

  sincronizacionesEnCurso.set(usuarioId, tarea)
  return tarea
}
