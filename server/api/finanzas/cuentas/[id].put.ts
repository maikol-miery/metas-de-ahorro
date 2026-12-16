import { CuentaFinanza } from '../../../models'
import { esquemaEditarCuentaFinanza } from '../../../utils/esquemasZod'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const id = Number(getRouterParam(event, 'id'))
  if (!id || isNaN(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID de cuenta inválido' })
  }

  const cuerpo = await readBody(event)
  const validacion = esquemaEditarCuentaFinanza.safeParse(cuerpo)
  if (!validacion.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validacion.error.errors[0]?.message || 'Datos de cuenta inválidos'
    })
  }

  const cuenta = await CuentaFinanza.findOne({
    where: { id, usuarioId: sesion.id }
  })
  if (!cuenta) {
    throw createError({ statusCode: 404, statusMessage: 'Cuenta no encontrada' })
  }

  const datos = validacion.data
  if (datos.esPrincipal) {
    await CuentaFinanza.update(
      { esPrincipal: false },
      { where: { usuarioId: sesion.id, esPrincipal: true } }
    )
  }

  if (datos.nombre !== undefined) cuenta.nombre = datos.nombre.trim()
  if (datos.proposito !== undefined) cuenta.proposito = datos.proposito?.trim() || null
  if (datos.moneda !== undefined) cuenta.moneda = datos.moneda
  if (datos.saldoActual !== undefined) cuenta.saldoActual = datos.saldoActual
  if (datos.icono !== undefined) cuenta.icono = datos.icono
  if (datos.color !== undefined) cuenta.color = datos.color
  if (datos.esPrincipal !== undefined) cuenta.esPrincipal = datos.esPrincipal
  if (datos.activa !== undefined) cuenta.activa = datos.activa

  await cuenta.save()

  return {
    mensaje: '¡Cuenta actualizada!',
    cuenta
  }
})
