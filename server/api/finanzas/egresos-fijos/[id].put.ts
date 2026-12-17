import { EgresoFijo, PagoEgresoProgramado, CuentaFinanza, CategoriaFinanza } from '../../../models'
import { esquemaCrearEgresoFijo } from '../../../utils/esquemasZod'
import { sincronizarProgramacionesUsuario } from '../../../utils/programacionFinanzas'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const id = Number(getRouterParam(event, 'id'))
  if (!id || isNaN(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID inválido' })
  }

  const cuerpo = await readBody(event)
  const validacion = esquemaCrearEgresoFijo.safeParse(cuerpo)
  if (!validacion.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validacion.error.errors[0]?.message || 'Datos inválidos'
    })
  }

  const egreso = await EgresoFijo.findOne({
    where: { id, usuarioId: sesion.id, activo: true }
  })
  if (!egreso) {
    throw createError({ statusCode: 404, statusMessage: 'Egreso fijo no encontrado' })
  }

  const datos = validacion.data
  const cuenta = await CuentaFinanza.findOne({
    where: { id: datos.cuentaId, usuarioId: sesion.id, activa: true }
  })
  if (!cuenta) {
    throw createError({ statusCode: 404, statusMessage: 'La cuenta seleccionada no existe' })
  }

  if (datos.categoriaId) {
    const cat = await CategoriaFinanza.findOne({
      where: { id: datos.categoriaId, usuarioId: sesion.id, activa: true }
    })
    if (!cat) {
      throw createError({ statusCode: 404, statusMessage: 'La categoría seleccionada no existe' })
    }
  }

  egreso.cuentaId = datos.cuentaId
  egreso.categoriaId = datos.categoriaId || null
  egreso.titulo = datos.titulo.trim()
  egreso.montoEstimado = datos.montoEstimado
  egreso.moneda = datos.moneda
  egreso.diaEsperado = datos.diaEsperado
  await egreso.save()

  await PagoEgresoProgramado.destroy({
    where: { egresoFijoId: id, usuarioId: sesion.id, estado: 'pendiente' }
  })
  await sincronizarProgramacionesUsuario(sesion.id)

  return {
    mensaje: '¡Egreso fijo actualizado!',
    egresoFijo: egreso
  }
})
