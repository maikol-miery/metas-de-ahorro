import { TasaCambio } from '../models'

const CUATRO_HORAS_MS = 4 * 60 * 60 * 1000
const URL_DOLAR_BCV = 'https://ve.dolarapi.com/v1/dolares/oficial'

export interface InfoTasaBcv {
  id: number
  fuente: string
  valorBsPorUsd: number
  fechaActualizacion: Date
  desdeCache?: boolean
}

export function redondear2(valor: number): number {
  return Math.round(valor * 100) / 100
}

export function redondear4(valor: number): number {
  return Math.round(valor * 10000) / 10000
}

/**
 * Obtiene la tasa oficial BCV vigente usando caché de 4 horas en la tabla TasaCambio.
 * Si expiró o no existe, consulta ve.dolarapi.com y almacena el nuevo valor.
 */
export async function obtenerTasaBcvActual(forzarRefresco = false): Promise<InfoTasaBcv> {
  const ultimaTasa = await TasaCambio.findOne({
    order: [['fechaActualizacion', 'DESC']]
  })

  if (ultimaTasa && !forzarRefresco) {
    const edadMs = Date.now() - new Date(ultimaTasa.fechaActualizacion).getTime()
    if (edadMs < CUATRO_HORAS_MS && Number(ultimaTasa.valorBsPorUsd) > 0) {
      return {
        id: ultimaTasa.id,
        fuente: ultimaTasa.fuente,
        valorBsPorUsd: Number(ultimaTasa.valorBsPorUsd),
        fechaActualizacion: ultimaTasa.fechaActualizacion,
        desdeCache: true
      }
    }
  }

  try {
    const controlador = new AbortController()
    const temporizador = setTimeout(() => controlador.abort(), 6000)

    const respuesta = await fetch(URL_DOLAR_BCV, {
      signal: controlador.signal,
      headers: { Accept: 'application/json' }
    })
    clearTimeout(temporizador)

    if (respuesta.ok) {
      const datos = (await respuesta.json()) as { promedio?: number; fechaActualizacion?: string }
      const promedio = Number(datos?.promedio)

      if (!isNaN(promedio) && promedio > 0) {
        const nuevaTasa = await TasaCambio.create({
          fuente: 'BCV',
          valorBsPorUsd: redondear4(promedio),
          fechaActualizacion: new Date()
        })

        return {
          id: nuevaTasa.id,
          fuente: nuevaTasa.fuente,
          valorBsPorUsd: Number(nuevaTasa.valorBsPorUsd),
          fechaActualizacion: nuevaTasa.fechaActualizacion,
          desdeCache: false
        }
      }
    }
  } catch (err) {
    console.warn('Aviso: no se pudo consultar la API oficial del BCV:', err)
  }

  // Respaldo: usar última tasa almacenada si la API falló
  if (ultimaTasa && Number(ultimaTasa.valorBsPorUsd) > 0) {
    return {
      id: ultimaTasa.id,
      fuente: ultimaTasa.fuente,
      valorBsPorUsd: Number(ultimaTasa.valorBsPorUsd),
      fechaActualizacion: ultimaTasa.fechaActualizacion,
      desdeCache: true
    }
  }

  // Fallback seguro inicial si nunca hubo conexión
  const tasaRespaldo = await TasaCambio.create({
    fuente: 'Manual (Inicial)',
    valorBsPorUsd: 50,
    fechaActualizacion: new Date()
  })

  return {
    id: tasaRespaldo.id,
    fuente: tasaRespaldo.fuente,
    valorBsPorUsd: Number(tasaRespaldo.valorBsPorUsd),
    fechaActualizacion: tasaRespaldo.fechaActualizacion,
    desdeCache: false
  }
}

/**
 * Guarda un ajuste manual de la tasa BCV desde la app.
 */
export async function guardarTasaManual(valorBsPorUsd: number, fuente = 'Manual'): Promise<InfoTasaBcv> {
  const nuevaTasa = await TasaCambio.create({
    fuente: fuente.trim() || 'Manual',
    valorBsPorUsd: redondear4(valorBsPorUsd),
    fechaActualizacion: new Date()
  })

  return {
    id: nuevaTasa.id,
    fuente: nuevaTasa.fuente,
    valorBsPorUsd: Number(nuevaTasa.valorBsPorUsd),
    fechaActualizacion: nuevaTasa.fechaActualizacion,
    desdeCache: false
  }
}

/**
 * Calcula y congela los equivalentes en USD y VES usando la tasa BCV del momento.
 */
export function calcularMontosBimoneda(
  montoOriginal: number,
  monedaOriginal: 'VES' | 'USD' | 'USDT',
  tasaBcv: number
): { montoUsd: number; montoVes: number } {
  if (monedaOriginal === 'VES') {
    const montoVes = redondear2(montoOriginal)
    const montoUsd = tasaBcv > 0 ? redondear2(montoOriginal / tasaBcv) : 0
    return { montoUsd, montoVes }
  }

  const montoUsd = redondear2(montoOriginal)
  const montoVes = redondear2(montoOriginal * tasaBcv)
  return { montoUsd, montoVes }
}

/**
 * Convierte un monto desde su moneda original hacia la moneda nativa de una billetera.
 */
export function convertirAMonedaCuenta(
  montoOriginal: number,
  monedaOriginal: 'VES' | 'USD' | 'USDT',
  monedaCuenta: 'VES' | 'USD' | 'USDT',
  tasaBcv: number
): number {
  const origenEsVes = monedaOriginal === 'VES'
  const destinoEsVes = monedaCuenta === 'VES'

  if (origenEsVes === destinoEsVes) {
    return redondear2(montoOriginal)
  }

  if (origenEsVes && !destinoEsVes) {
    return tasaBcv > 0 ? redondear2(montoOriginal / tasaBcv) : 0
  }

  return redondear2(montoOriginal * tasaBcv)
}
