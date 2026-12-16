import { Op } from 'sequelize'
import { CuentaFinanza, MovimientoFinanza, IngresoFijo, EgresoFijo } from '../../../models'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const id = Number(getRouterParam(event, 'id'))
  if (!id || isNaN(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID de cuenta inválido' })
  }

  const cuenta = await CuentaFinanza.findOne({
    where: { id, usuarioId: sesion.id }
  })
  if (!cuenta) {
    throw createError({ statusCode: 404, statusMessage: 'Cuenta no encontrada' })
  }

  const [movs, ingresos, egresos] = await Promise.all([
    MovimientoFinanza.count({
      where: {
        usuarioId: sesion.id,
        [Op.or]: [{ cuentaId: id }, { cuentaDestinoId: id }]
      }
    }),
    IngresoFijo.count({ where: { usuarioId: sesion.id, cuentaId: id } }),
    EgresoFijo.count({ where: { usuarioId: sesion.id, cuentaId: id } })
  ])

  if (movs > 0 || ingresos > 0 || egresos > 0) {
    // Archivar para conservar la auditoría histórica intacta
    cuenta.activa = false
    cuenta.esPrincipal = false
    await cuenta.save()
    return {
      mensaje: 'Cuenta archivada (se conservó su historial auditable).',
      archivada: true
    }
  }

  await cuenta.destroy()
  return {
    mensaje: 'Cuenta eliminada correctamente.',
    archivada: false
  }
})
