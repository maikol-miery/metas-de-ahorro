import { IngresoFijo, CobroProgramado, CuentaFinanza, CategoriaFinanza } from '../../../models'
import { sincronizarProgramacionesUsuario } from '../../../utils/programacionFinanzas'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  await sincronizarProgramacionesUsuario(sesion.id)

  const [ingresosFijos, cobrosPendientes] = await Promise.all([
    IngresoFijo.findAll({
      where: { usuarioId: sesion.id, activo: true },
      include: [
        { model: CuentaFinanza, as: 'cuenta', attributes: ['id', 'nombre', 'moneda', 'icono', 'color'] },
        { model: CategoriaFinanza, as: 'categoria', attributes: ['id', 'nombre', 'icono', 'color'] }
      ],
      order: [['createdAt', 'DESC']]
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
    })
  ])

  return {
    ingresosFijos,
    cobrosPendientes
  }
})
