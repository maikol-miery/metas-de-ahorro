import { Usuario } from '../../../models'

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const usuario = await Usuario.findByPk(sesion.id)
  if (!usuario) {
    throw createError({ statusCode: 404, statusMessage: 'Usuario no encontrado' })
  }

  usuario.telegramChatId = null
  usuario.codigoVinculacionTelegram = null
  await usuario.save()

  return {
    mensaje: 'Cuenta de Telegram desvinculada correctamente.'
  }
})
