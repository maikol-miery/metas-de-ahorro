import { esquemaActualizarTasa } from '../../utils/esquemasZod'
import { guardarTasaManual } from '../../utils/tasaBcv'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const cuerpo = await readBody(event)
  const validacion = esquemaActualizarTasa.safeParse(cuerpo)
  if (!validacion.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validacion.error.errors[0]?.message || 'Tasa inválida'
    })
  }

  const tasa = await guardarTasaManual(validacion.data.valorBsPorUsd, validacion.data.fuente)

  return {
    mensaje: `Tasa actualizada a Bs. ${tasa.valorBsPorUsd.toFixed(2)} por USD`,
    tasa
  }
})
