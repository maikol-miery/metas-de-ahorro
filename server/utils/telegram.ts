export interface BotonInlineTelegram {
  text: string
  callback_data: string
}

function obtenerTokenBot(): string {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) {
    throw new Error('TELEGRAM_BOT_TOKEN no está configurado en las variables de entorno')
  }
  return token
}

function urlApiTelegram(metodo: string): string {
  return `https://api.telegram.org/bot${obtenerTokenBot()}/${metodo}`
}

export async function enviarMensajeTelegram(
  chatId: string | number,
  texto: string,
  botonesInline?: BotonInlineTelegram[][]
): Promise<any> {
  const cuerpo: Record<string, any> = {
    chat_id: chatId,
    text: texto,
    parse_mode: 'HTML'
  }

  if (botonesInline && botonesInline.length > 0) {
    cuerpo.reply_markup = {
      inline_keyboard: botonesInline
    }
  }

  const respuesta = await fetch(urlApiTelegram('sendMessage'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo)
  })

  if (!respuesta.ok) {
    const detalle = await respuesta.text().catch(() => '')
    console.error('Error sendMessage Telegram:', detalle)
  }

  return respuesta.json().catch(() => null)
}

export async function editarMensajeTelegram(
  chatId: string | number,
  messageId: number,
  texto: string,
  botonesInline?: BotonInlineTelegram[][]
): Promise<any> {
  const cuerpo: Record<string, any> = {
    chat_id: chatId,
    message_id: messageId,
    text: texto,
    parse_mode: 'HTML'
  }

  if (botonesInline && botonesInline.length > 0) {
    cuerpo.reply_markup = {
      inline_keyboard: botonesInline
    }
  } else {
    cuerpo.reply_markup = { inline_keyboard: [] }
  }

  const respuesta = await fetch(urlApiTelegram('editMessageText'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo)
  })

  if (!respuesta.ok) {
    const detalle = await respuesta.text().catch(() => '')
    console.error('Error editMessageText Telegram:', detalle)
  }

  return respuesta.json().catch(() => null)
}

export async function responderCallbackTelegram(
  callbackQueryId: string,
  texto?: string
): Promise<void> {
  await fetch(urlApiTelegram('answerCallbackQuery'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      callback_query_id: callbackQueryId,
      text: texto || undefined
    })
  }).catch(() => {})
}

export async function descargarArchivoTelegramBase64(fileId: string): Promise<{
  base64: string
  mimeType: string
  tamanoBytes: number
}> {
  const token = obtenerTokenBot()
  const respInfo = await fetch(urlApiTelegram(`getFile?file_id=${encodeURIComponent(fileId)}`))
  if (!respInfo.ok) {
    throw new Error('No se pudo obtener información del archivo en Telegram')
  }

  const jsonInfo = (await respInfo.json()) as { ok: boolean; result?: { file_path?: string } }
  const filePath = jsonInfo?.result?.file_path
  if (!filePath) {
    throw new Error('Telegram no devolvió la ruta del archivo')
  }

  const urlDescarga = `https://api.telegram.org/file/bot${token}/${filePath}`
  const respArchivo = await fetch(urlDescarga)
  if (!respArchivo.ok) {
    throw new Error('No se pudo descargar la imagen desde Telegram')
  }

  const arrayBuffer = await respArchivo.arrayBuffer()
  const buffer = Buffer.from(arrayBuffer)

  let mimeType = 'image/jpeg'
  if (filePath.endsWith('.png')) mimeType = 'image/png'
  else if (filePath.endsWith('.webp')) mimeType = 'image/webp'

  return {
    base64: buffer.toString('base64'),
    mimeType,
    tamanoBytes: buffer.byteLength
  }
}

export function agruparBotonesEnFilas(
  botones: BotonInlineTelegram[],
  columnas = 2
): BotonInlineTelegram[][] {
  const filas: BotonInlineTelegram[][] = []
  for (let i = 0; i < botones.length; i += columnas) {
    filas.push(botones.slice(i, i + columnas))
  }
  return filas
}
