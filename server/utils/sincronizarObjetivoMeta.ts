import type { Transaction } from 'sequelize'
import { Meta, SubMeta, CeldaCuadricula, HistorialAbono } from '../models'
import { generarMontosCuadricula } from './generadorCuadricula'

/**
 * Recalcula el montoObjetivo de la meta a partir de la suma de sus submetas
 * y ajusta los cuadritos no tachados sin perder el progreso ya ahorrado.
 */
export async function sincronizarObjetivoDesdeSubmetas(metaId: number, transaction: Transaction) {
  const meta = await Meta.findByPk(metaId, { transaction })
  if (!meta) return

  const submetas = await SubMeta.findAll({
    where: { metaId },
    transaction
  })

  if (submetas.length === 0) return

  const nuevoObjetivo = Math.round(
    submetas.reduce((acc, s) => acc + Number(s.montoObjetivo), 0) * 100
  ) / 100

  if (nuevoObjetivo <= 0) return

  const celdasExistentes = await CeldaCuadricula.findAll({
    where: { metaId },
    transaction
  })

  const totalTachado = Math.round(
    celdasExistentes
      .filter((c) => c.estaTachada)
      .reduce((acc, c) => acc + Number(c.monto), 0) * 100
  ) / 100

  if (nuevoObjetivo < totalTachado) {
    throw createError({
      statusCode: 400,
      statusMessage: `La suma de los hitos ($${nuevoObjetivo}) no puede ser menor a lo ya ahorrado en cuadritos ($${totalTachado}).`
    })
  }

  if (Number(meta.montoObjetivo) !== nuevoObjetivo) {
    await CeldaCuadricula.destroy({
      where: { metaId, estaTachada: false },
      transaction
    })

    const montoRestante = Math.round((nuevoObjetivo - totalTachado) * 100) / 100
    const topeAjustado = Math.min(Number(meta.topeMaximoCelda), nuevoObjetivo)

    if (montoRestante > 0) {
      const nuevosMontos = generarMontosCuadricula(montoRestante, topeAjustado)
      const nuevasCeldas = nuevosMontos.map((monto) => ({
        metaId,
        monto,
        estaTachada: false,
        tachadaPorUsuarioId: null,
        fechaTachado: null
      }))
      await CeldaCuadricula.bulkCreate(nuevasCeldas, { transaction })
    }

    meta.montoObjetivo = nuevoObjetivo
  }

  const historialAbonosLibres = await HistorialAbono.findAll({
    where: { metaId, tipo: 'abono_libre' },
    transaction
  })
  const totalLibres = historialAbonosLibres.reduce((acc, h) => acc + Number(h.monto), 0)
  const granTotal = totalTachado + totalLibres

  meta.estado = granTotal >= Number(meta.montoObjetivo) ? 'completada' : 'activa'
  await meta.save({ transaction })
}
