import { IngresoFijo, CobroProgramado, CuentaFinanza, CategoriaFinanza } from '../../../models'
import { esquemaCrearIngresoFijo } from '../../../utils/esquemasZod'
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
  const validacion = esquemaCrearIngresoFijo.safeParse(cuerpo)
  if (!validacion.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validacion.error.errors[0]?.message || 'Datos inválidos'
    })
  }

  const ingreso = await IngresoFijo.findOne({
    where: { id, usuarioId: sesion.id, activo: true }
  })
  if (!ingreso) {
    throw createError({ statusCode: 404, statusMessage: 'Ingreso fijo no encontrado' })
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

  ingreso.cuentaId = datos.cuentaId
  ingreso.categoriaId = datos.categoriaId || null
  ingreso.titulo = datos.titulo.trim()
  ingreso.montoEsperado = datos.montoEsperado
  ingreso.moneda = datos.moneda
  ingreso.frecuencia = datos.frecuencia
  ingreso.diaEsperado = datos.diaEsperado
  await ingreso.save()

  await CobroProgramado.destroy({
    where: { ingresoFijoId: id, usuarioId: sesion.id, estado: ['pendiente', 'atrasado'] }
  })
  await sincronizarProgramacionesUsuario(sesion.id)

  return {
    mensaje: '¡Ingreso fijo actualizado!',
    ingresoFijo: ingreso
  }
})
