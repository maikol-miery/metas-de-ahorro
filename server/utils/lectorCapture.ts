export interface ResultadoLecturaCapture {
  monto: number | null
  moneda: 'VES' | 'USD' | 'USDT'
  referencia: string | null
  fecha: string | null
  banco: string | null
  destinatario: string | null
}

function normalizarNumero(valor: unknown): number | null {
  if (typeof valor === 'number' && !isNaN(valor) && valor > 0) {
    return Math.round(valor * 100) / 100
  }
  if (typeof valor !== 'string') return null

  let limpio = valor.replace(/[^0-9.,]/g, '').trim()
  if (!limpio) return null

  // Manejar formato venezolano (1.250,50) vs formato US (1,250.50)
  const ultimaComa = limpio.lastIndexOf(',')
  const ultimoPunto = limpio.lastIndexOf('.')

  if (ultimaComa > ultimoPunto) {
    limpio = limpio.replace(/\./g, '').replace(',', '.')
  } else if (ultimoPunto > ultimaComa) {
    limpio = limpio.replace(/,/g, '')
  } else if (ultimaComa !== -1) {
    limpio = limpio.replace(',', '.')
  }

  const num = parseFloat(limpio)
  return !isNaN(num) && num > 0 ? Math.round(num * 100) / 100 : null
}

function normalizarMoneda(valor: unknown): 'VES' | 'USD' | 'USDT' {
  const texto = String(valor || '').toUpperCase().trim()
  if (texto.includes('USDT')) return 'USDT'
  if (texto.includes('USD') || texto.includes('$') || texto.includes('DOLAR')) return 'USD'
  return 'VES'
}

/**
 * Envía una captura de pantalla de Pago Móvil o transferencia en Base64 a Gemini Vision API
 * y devuelve un JSON estricto con los datos financieros extraídos.
 */
export async function leerCaptureConGemini(
  imagenBase64: string,
  mimeType = 'image/jpeg'
): Promise<ResultadoLecturaCapture> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY no está configurada en las variables de entorno')
  }

  const prompt = `Analiza esta captura de comprobante bancario o Pago Móvil de Venezuela (o Binance/Zelle/transferencia).
Devuelve ÚNICAMENTE un objeto JSON válido sin texto adicional ni bloques markdown, con exactamente estas claves:
{
  "monto": numero positivo con punto decimal (ejemplo: 1250.50), o null si no es legible,
  "moneda": "VES" si es en bolívares (Bs, Bs.S, VES), "USDT" si es Binance/USDT, o "USD" si es en dólares ($),
  "referencia": string con el número de referencia u operación, o null,
  "fecha": string en formato YYYY-MM-DD si aparece, o null,
  "banco": string con el nombre del banco o plataforma (ej. "Banco de Venezuela", "Provincial", "Mercantil", "Banesco", "Binance"), o null,
  "destinatario": string con el nombre o concepto/beneficiario si aparece, o null
}`

  const modelos = [
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-flash-lite-latest',
    'gemini-flash-latest'
  ]
  let ultimoError: unknown = null

  for (const modelo of modelos) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${encodeURIComponent(apiKey)}`
      const respuesta = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: mimeType,
                    data: imagenBase64
                  }
                }
              ]
            }
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json'
          }
        })
      })

      if (!respuesta.ok) {
        const errTexto = await respuesta.text().catch(() => '')
        ultimoError = new Error(`Gemini (${modelo}) respondió ${respuesta.status}: ${errTexto}`)
        continue
      }

      const data = (await respuesta.json()) as any
      const textoCrudo = data?.candidates?.[0]?.content?.parts?.[0]?.text || ''
      const jsonLimpio = textoCrudo
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '')
        .trim()

      const parsed = JSON.parse(jsonLimpio)

      return {
        monto: normalizarNumero(parsed.monto),
        moneda: normalizarMoneda(parsed.moneda),
        referencia: parsed.referencia ? String(parsed.referencia).trim() : null,
        fecha: parsed.fecha ? String(parsed.fecha).trim() : null,
        banco: parsed.banco ? String(parsed.banco).trim() : null,
        destinatario: parsed.destinatario ? String(parsed.destinatario).trim() : null
      }
    } catch (err) {
      ultimoError = err
    }
  }

  console.error('Error al leer capture con Gemini Vision:', ultimoError)
  throw new Error('No se pudo leer el comprobante con IA. Verifica que la imagen sea clara.')
}
