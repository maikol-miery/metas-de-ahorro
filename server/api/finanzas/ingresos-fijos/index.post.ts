import { IngresoFijo, CuentaFinanza, CategoriaFinanza } from '../../../models'
import { esquemaCrearIngresoFijo } from '../../../utils/esquemasZod'
import { sincronizarProgramacionesUsuario } from '../../../utils/programacionFinanzas'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const cuerpo = await readBody(event)
  const validacion = esquemaCrearIngresoFijo.safeParse(cuerpo)
  if (!validacion.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validacion.error.errors[0]?.message || 'Datos de ingreso fijo inválidos'
    })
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

  const ingresoFijo = await IngresoFijo.create({
    usuarioId: sesion.id,
    cuentaId: datos.cuentaId,
    categoriaId: datos.categoriaId || null,
    titulo: datos.titulo.trim(),
    montoEsperado: datos.montoEsperado,
    moneda: datos.moneda,
    frecuencia: datos.frecuencia,
    diaEsperado: datos.diaEsperado,
    activo: true
  })

  await sincronizarProgramacionesUsuario(sesion.id)

  return {
    mensaje: '¡Ingreso fijo programado!',
    ingresoFijo
  }
})
