import { obtenerTasaBcvActual } from '../../utils/tasaBcv'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const query = getQuery(event)
  const forzar = query.refrescar === '1' || query.refrescar === 'true'
  const tasa = await obtenerTasaBcvActual(forzar)

  return { tasa }
})
