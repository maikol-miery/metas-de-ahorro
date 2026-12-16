import { CuentaFinanza } from '../../../models'
import { esquemaCrearCuentaFinanza } from '../../../utils/esquemasZod'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const cuerpo = await readBody(event)
  const validacion = esquemaCrearCuentaFinanza.safeParse(cuerpo)
  if (!validacion.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validacion.error.errors[0]?.message || 'Datos de cuenta inválidos'
    })
  }

  const datos = validacion.data

  if (datos.esPrincipal) {
    await CuentaFinanza.update(
      { esPrincipal: false },
      { where: { usuarioId: sesion.id, esPrincipal: true } }
    )
  }

  const cuenta = await CuentaFinanza.create({
    usuarioId: sesion.id,
    nombre: datos.nombre.trim(),
    proposito: datos.proposito?.trim() || null,
    moneda: datos.moneda,
    saldoActual: datos.saldoActual,
    icono: datos.icono || '🏦',
    color: datos.color || '#90AD2E',
    esPrincipal: datos.esPrincipal,
    activa: true
  })

  return {
    mensaje: '¡Cuenta creada exitosamente!',
    cuenta
  }
})
