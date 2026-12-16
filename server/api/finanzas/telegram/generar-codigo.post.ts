import crypto from 'node:crypto'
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

  const codigo = `FIN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
  usuario.codigoVinculacionTelegram = codigo
  await usuario.save()

  return {
    mensaje: 'Código de vinculación generado.',
    codigo,
    comando: `/vincular ${codigo}`
  }
})
