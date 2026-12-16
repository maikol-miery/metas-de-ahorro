import { EgresoFijo, PagoEgresoProgramado, CuentaFinanza, CategoriaFinanza } from '../../../models'
import { sincronizarProgramacionesUsuario } from '../../../utils/programacionFinanzas'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  await sincronizarProgramacionesUsuario(sesion.id)

  const [egresosFijos, pagosPendientes] = await Promise.all([
    EgresoFijo.findAll({
      where: { usuarioId: sesion.id, activo: true },
      include: [
        { model: CuentaFinanza, as: 'cuenta', attributes: ['id', 'nombre', 'moneda', 'icono', 'color'] },
        { model: CategoriaFinanza, as: 'categoria', attributes: ['id', 'nombre', 'icono', 'color'] }
      ],
      order: [['createdAt', 'DESC']]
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
    })
  ])

  return {
    egresosFijos,
    pagosPendientes
  }
})
