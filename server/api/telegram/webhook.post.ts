import { Usuario, CuentaFinanza, CategoriaFinanza, MovimientoFinanza } from '../../models'
import { sequelize } from '../../utils/db'
import {
  obtenerTasaBcvActual,
  calcularMontosBimoneda,
  convertirAMonedaCuenta,
  redondear2
} from '../../utils/tasaBcv'
import {
  enviarMensajeTelegram,
  editarMensajeTelegram,
  responderCallbackTelegram,
  descargarArchivoTelegramBase64,
  agruparBotonesEnFilas,
  type BotonInlineTelegram
} from '../../utils/telegram'
import { leerCaptureConGemini } from '../../utils/lectorCapture'

function normalizarTexto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/**
 * Interpreta un monto con sufijo opcional: "500bs", "12.5$", "$15", "20usdt", "1.200,50bs"
 */
function parsearMontoYMoneda(token: string): { monto: number; moneda: 'VES' | 'USD' | 'USDT' } | null {
  const limpio = token.trim().toLowerCase()
  let moneda: 'VES' | 'USD' | 'USDT' = 'USD'

  if (limpio.includes('bs') || limpio.includes('ves')) {
    moneda = 'VES'
  } else if (limpio.includes('usdt')) {
    moneda = 'USDT'
  } else if (limpio.includes('$') || limpio.includes('usd')) {
    moneda = 'USD'
  }

  let numStr = limpio.replace(/[^0-9.,]/g, '')
  if (!numStr) return null

  const ultimaComa = numStr.lastIndexOf(',')
  const ultimoPunto = numStr.lastIndexOf('.')
  if (ultimaComa > ultimoPunto) {
    numStr = numStr.replace(/\./g, '').replace(',', '.')
  } else if (ultimoPunto > ultimaComa) {
    numStr = numStr.replace(/,/g, '')
  } else if (ultimaComa !== -1) {
    numStr = numStr.replace(',', '.')
  }

  const monto = parseFloat(numStr)
  if (isNaN(monto) || monto <= 0) return null

  return { monto: redondear2(monto), moneda }
}

function buscarCuentaFlexible(cuentas: CuentaFinanza[], consulta: string): CuentaFinanza | null {
  const q = normalizarTexto(consulta)
  if (!q) return null

  // Coincidencia exacta
  const exacta = cuentas.find((c) => normalizarTexto(c.nombre) === q)
  if (exacta) return exacta

  // Coincidencia por inclusión
  const incluida = cuentas.find(
    (c) => normalizarTexto(c.nombre).includes(q) || q.includes(normalizarTexto(c.nombre))
  )
  if (incluida) return incluida

  // Coincidencia por palabras clave (ej. "bdv" -> "Banco de Venezuela")
  const abreviaturas: Record<string, string[]> = {
    bdv: ['venezuela', 'bdv'],
    provincial: ['provincial', 'bbva'],
    binance: ['binance', 'usdt'],
    efectivo: ['efectivo', 'cash']
  }

  for (const [, sinonimos] of Object.entries(abreviaturas)) {
    if (sinonimos.some((s) => q.includes(s))) {
      const encontrada = cuentas.find((c) =>
        sinonimos.some((s) => normalizarTexto(c.nombre).includes(s))
      )
      if (encontrada) return encontrada
    }
  }

  return null
}

async function construirTecladoCategorias(
  usuarioId: number,
  movimientoId: number,
  tipo: 'ingreso' | 'gasto'
): Promise<{ textoExtra: string; filas: BotonInlineTelegram[][] }> {
  const categorias = await CategoriaFinanza.findAll({
    where: { usuarioId, tipo, activa: true },
    order: [['nombre', 'ASC']]
  })

  const botones: BotonInlineTelegram[] = categorias.map((cat) => ({
    text: `${cat.icono || '🏷️'} ${cat.nombre}`,
    callback_data: `cat_${movimientoId}_${cat.id}`
  }))

  let textoExtra = ''
  if (botones.length === 0) {
    textoExtra =
      '\n\n⚠️ <i>Aún no tienes categorías de ' +
      tipo +
      ' creadas. Puedes crearlas en la sección Finanzas de la web o continuar sin categoría:</i>'
    botones.push({
      text: '🏷️ Sin categoría',
      callback_data: `cat_${movimientoId}_0`
    })
  }

  const filas = agruparBotonesEnFilas(botones, 2)
  filas.push([{ text: '❌ Cancelar', callback_data: `cancelar_${movimientoId}` }])

  return { textoExtra, filas }
}

async function construirTecladoCuentas(
  usuarioId: number,
  movimientoId: number
): Promise<{ sinCuentas: boolean; filas: BotonInlineTelegram[][] }> {
  const cuentas = await CuentaFinanza.findAll({
    where: { usuarioId, activa: true },
    order: [
      ['esPrincipal', 'DESC'],
      ['nombre', 'ASC']
    ]
  })

  if (cuentas.length === 0) {
    return {
      sinCuentas: true,
      filas: [[{ text: '❌ Cancelar', callback_data: `cancelar_${movimientoId}` }]]
    }
  }

  const botones: BotonInlineTelegram[] = cuentas.map((cta) => ({
    text: `${cta.icono || '🏦'} ${cta.nombre} (${cta.moneda})`,
    callback_data: `cta_${movimientoId}_${cta.id}`
  }))

  const filas = agruparBotonesEnFilas(botones, 2)
  filas.push([{ text: '❌ Cancelar', callback_data: `cancelar_${movimientoId}` }])

  return { sinCuentas: false, filas }
}

export default defineEventHandler(async (event) => {
  try {
    const update = (await readBody(event)) as any
    if (!update) return { ok: true }

    // =====================================================
    // 1. MANEJO DE BOTONES INLINE (CALLBACK QUERIES)
    // =====================================================
    if (update.callback_query) {
      const cb = update.callback_query
      const chatId = String(cb.message?.chat?.id || cb.from?.id || '')
      const messageId = Number(cb.message?.message_id)
      const data = String(cb.data || '')

      const usuario = await Usuario.findOne({ where: { telegramChatId: chatId } })
      if (!usuario) {
        await responderCallbackTelegram(cb.id, 'Debes vincular tu cuenta desde la web primero.')
        return { ok: true }
      }

      // Cancelar operación
      if (data.startsWith('cancelar_')) {
        const movId = Number(data.replace('cancelar_', ''))
        await MovimientoFinanza.destroy({
          where: { id: movId, usuarioId: usuario.id, estadoTelegram: ['pendiente_tipo', 'pendiente_categoria', 'pendiente_cuenta'] }
        })
        await responderCallbackTelegram(cb.id, 'Cancelado')
        await editarMensajeTelegram(chatId, messageId, '❌ <b>Operación cancelada.</b>')
        return { ok: true }
      }

      // Paso 1 -> Paso 2: Selección de Tipo (Ingreso / Gasto)
      if (data.startsWith('tipo_')) {
        const partes = data.split('_')
        const movId = Number(partes[1])
        const tipoElegido = partes[2] as 'ingreso' | 'gasto'

        const mov = await MovimientoFinanza.findOne({
          where: { id: movId, usuarioId: usuario.id }
        })
        if (!mov || mov.estadoTelegram === 'confirmado') {
          await responderCallbackTelegram(cb.id, 'Este movimiento ya fue procesado o expiró.')
          return { ok: true }
        }

        mov.tipo = tipoElegido
        mov.estadoTelegram = 'pendiente_categoria'
        await mov.save()

        const { textoExtra, filas } = await construirTecladoCategorias(usuario.id, mov.id, tipoElegido)
        const etiquetaTipo = tipoElegido === 'ingreso' ? '📥 Ingreso' : '📤 Gasto'

        await responderCallbackTelegram(cb.id, etiquetaTipo)
        await editarMensajeTelegram(
          chatId,
          messageId,
          `<b>${etiquetaTipo}</b> · Bs. ${mov.montoVes.toFixed(2)} ≈ <b>$${mov.montoUsd.toFixed(2)} USD</b>\n📝 ${escaparHtml(mov.descripcion)}\n\n<b>Paso 2:</b> Elige una categoría:${textoExtra}`,
          filas
        )
        return { ok: true }
      }

      // Paso 2 -> Paso 3: Selección de Categoría
      if (data.startsWith('cat_')) {
        const partes = data.split('_')
        const movId = Number(partes[1])
        const catId = Number(partes[2])

        const mov = await MovimientoFinanza.findOne({
          where: { id: movId, usuarioId: usuario.id }
        })
        if (!mov || mov.estadoTelegram === 'confirmado') {
          await responderCallbackTelegram(cb.id, 'Este movimiento ya fue procesado o expiró.')
          return { ok: true }
        }

        let nombreCategoria = 'Sin categoría'
        if (catId > 0) {
          const cat = await CategoriaFinanza.findOne({
            where: { id: catId, usuarioId: usuario.id, activa: true }
          })
          if (cat) {
            mov.categoriaId = cat.id
            nombreCategoria = `${cat.icono} ${cat.nombre}`
          }
        } else {
          mov.categoriaId = null
        }

        mov.estadoTelegram = 'pendiente_cuenta'
        await mov.save()

        const { sinCuentas, filas } = await construirTecladoCuentas(usuario.id, mov.id)
        const etiquetaTipo = mov.tipo === 'ingreso' ? '📥 Ingreso' : '📤 Gasto'

        await responderCallbackTelegram(cb.id, nombreCategoria)

        if (sinCuentas) {
          await editarMensajeTelegram(
            chatId,
            messageId,
            `⚠️ No tienes billeteras/cuentas activas aún.\nCrea al menos una cuenta en la sección <b>Finanzas</b> de la web para poder confirmar movimientos.`,
            filas
          )
          return { ok: true }
        }

        await editarMensajeTelegram(
          chatId,
          messageId,
          `<b>${etiquetaTipo}</b> · ${escaparHtml(nombreCategoria)}\n💵 Bs. ${mov.montoVes.toFixed(2)} ≈ <b>$${mov.montoUsd.toFixed(2)} USD</b>\n📝 ${escaparHtml(mov.descripcion)}\n\n<b>Paso 3:</b> ¿Qué cuenta/billetera usaste?`,
          filas
        )
        return { ok: true }
      }

      // Paso 3 -> Confirmación Final: Selección de Cuenta
      if (data.startsWith('cta_')) {
        const partes = data.split('_')
        const movId = Number(partes[1])
        const cuentaId = Number(partes[2])

        const resultado = await sequelize.transaction(async (t) => {
          const mov = await MovimientoFinanza.findOne({
            where: { id: movId, usuarioId: usuario.id },
            transaction: t
          })
          if (!mov || mov.estadoTelegram === 'confirmado') {
            return null
          }

          const cuenta = await CuentaFinanza.findOne({
            where: { id: cuentaId, usuarioId: usuario.id, activa: true },
            transaction: t
          })
          if (!cuenta) {
            return null
          }

          const deltaCuenta = convertirAMonedaCuenta(
            Number(mov.montoOriginal),
            mov.monedaOriginal,
            cuenta.moneda,
            Number(mov.tasaBcv)
          )

          if (mov.tipo === 'ingreso') {
            cuenta.saldoActual = redondear2(Number(cuenta.saldoActual) + deltaCuenta)
          } else {
            cuenta.saldoActual = redondear2(Number(cuenta.saldoActual) - deltaCuenta)
          }
          await cuenta.save({ transaction: t })

          mov.cuentaId = cuenta.id
          mov.estadoTelegram = 'confirmado'
          await mov.save({ transaction: t })

          const categoria = mov.categoriaId
            ? await CategoriaFinanza.findByPk(mov.categoriaId, { transaction: t })
            : null

          return { mov, cuenta, categoria }
        })

        if (!resultado) {
          await responderCallbackTelegram(cb.id, 'No se pudo confirmar o ya estaba confirmado.')
          return { ok: true }
        }

        const { mov, cuenta, categoria } = resultado
        const signo = mov.tipo === 'ingreso' ? '+' : '-'
        const etiquetaTipo = mov.tipo === 'ingreso' ? '📥 Ingreso' : '📤 Gasto'
        const catTexto = categoria ? `${categoria.icono} ${categoria.nombre}` : 'Sin categoría'
        const simboloSaldo = cuenta.moneda === 'VES' ? 'Bs. ' : '$'

        await responderCallbackTelegram(cb.id, '¡Registrado!')
        await editarMensajeTelegram(
          chatId,
          messageId,
          `✅ <b>¡Movimiento confirmado!</b>\n\n` +
            `• Tipo: <b>${etiquetaTipo}</b>\n` +
            `• Monto: <b>${signo}Bs. ${mov.montoVes.toFixed(2)}</b> (≈ $${mov.montoUsd.toFixed(2)} USD)\n` +
            `• Tasa BCV congelada: Bs. ${Number(mov.tasaBcv).toFixed(2)}\n` +
            `• Categoría: ${escaparHtml(catTexto)}\n` +
            `• Cuenta: ${cuenta.icono} <b>${escaparHtml(cuenta.nombre)}</b>\n` +
            `• Nuevo saldo: <b>${simboloSaldo}${Number(cuenta.saldoActual).toFixed(2)} ${cuenta.moneda}</b>\n` +
            `• Nota: ${escaparHtml(mov.descripcion)}`
        )
        return { ok: true }
      }

      await responderCallbackTelegram(cb.id)
      return { ok: true }
    }

    // =====================================================
    // 2. MANEJO DE MENSAJES DE TEXTO Y FOTOS
    // =====================================================
    const mensaje = update.message
    if (!mensaje || !mensaje.chat?.id) return { ok: true }

    const chatId = String(mensaje.chat.id)
    const texto = String(mensaje.text || '').trim()

    // A) Comando /vincular <CODIGO> (permitido antes de estar vinculado)
    if (texto.toLowerCase().startsWith('/vincular')) {
      const codigo = texto.split(/\s+/)[1]?.trim().toUpperCase()
      if (!codigo) {
        await enviarMensajeTelegram(
          chatId,
          '🔑 Usa el formato: <code>/vincular TU-CODIGO</code>\nPuedes generar tu código en la sección <b>Finanzas → Conectar Telegram</b> de la web.'
        )
        return { ok: true }
      }

      const usuarioConCodigo = await Usuario.findOne({
        where: { codigoVinculacionTelegram: codigo }
      })

      if (!usuarioConCodigo) {
        await enviarMensajeTelegram(
          chatId,
          '❌ Código inválido o expirado. Genera un nuevo código en la sección <b>Finanzas</b> de la web.'
        )
        return { ok: true }
      }

      // Desvincular este chat de cualquier cuenta previa para evitar choque de índice único
      await Usuario.update(
        { telegramChatId: null },
        { where: { telegramChatId: chatId } }
      )

      usuarioConCodigo.telegramChatId = chatId
      usuarioConCodigo.codigoVinculacionTelegram = null
      await usuarioConCodigo.save()

      await enviarMensajeTelegram(
        chatId,
        `✅ <b>¡Cuenta vinculada!</b> Hola ${escaparHtml(usuarioConCodigo.nombre)}, ya puedes enviarme tus captures, ingresos y gastos.\n\n` +
          `Comandos disponibles:\n` +
          `📸 Envía una <b>foto de capture</b> (opcionalmente con descripción)\n` +
          `📥 <code>/ingreso 50$ Quincena</code> o <code>/ingreso 1200bs Venta</code>\n` +
          `📤 <code>/gasto 250bs Almuerzo</code>\n` +
          `⇄ <code>/transferir 10$ de Binance a BDV Cambio</code>\n` +
          `💰 <code>/saldo</code>`
      )
      return { ok: true }
    }

    // B) Validar usuario vinculado para cualquier otra acción
    const usuario = await Usuario.findOne({ where: { telegramChatId: chatId } })
    if (!usuario) {
      await enviarMensajeTelegram(
        chatId,
        '🔒 Tu Telegram aún no está vinculado.\n\nEntra a la sección <b>💰 Finanzas → 🤖 Conectar Telegram</b> en la web, genera tu código y envíame:\n<code>/vincular TU-CODIGO</code>'
      )
      return { ok: true }
    }

    // C) Flujo por FOTO (Capture de Pago Móvil / Transferencia)
    if (Array.isArray(mensaje.photo) && mensaje.photo.length > 0) {
      const fotoMayorResolucion = mensaje.photo[mensaje.photo.length - 1]
      const caption = String(mensaje.caption || '').trim()

      await enviarMensajeTelegram(chatId, '🔍 Analizando tu comprobante con IA...')

      try {
        const { base64, mimeType, tamanoBytes } = await descargarArchivoTelegramBase64(fotoMayorResolucion.file_id)
        const lectura = await leerCaptureConGemini(base64, mimeType)

        if (!lectura.monto || lectura.monto <= 0) {
          await enviarMensajeTelegram(
            chatId,
            '⚠️ No pude identificar un monto válido en la imagen. Puedes registrarlo rápido con:\n<code>/gasto 100bs Descripción</code> o <code>/ingreso 100bs Descripción</code>'
          )
          return { ok: true }
        }

        const tasa = await obtenerTasaBcvActual()
        const { montoUsd, montoVes } = calcularMontosBimoneda(lectura.monto, lectura.moneda, tasa.valorBsPorUsd)

        const descripcionFinal =
          caption ||
          [lectura.destinatario, lectura.banco].filter(Boolean).join(' · ') ||
          'Comprobante desde Telegram'

        // Guardar data URL solo si es liviana para no sobrecargar la BD
        const comprobanteUrl = tamanoBytes <= 250_000 ? `data:${mimeType};base64,${base64}` : null

        const mov = await MovimientoFinanza.create({
          usuarioId: usuario.id,
          cuentaId: null,
          cuentaDestinoId: null,
          categoriaId: null,
          tipo: 'gasto',
          montoOriginal: lectura.monto,
          monedaOriginal: lectura.moneda,
          tasaBcv: tasa.valorBsPorUsd,
          montoUsd,
          montoVes,
          descripcion: descripcionFinal.slice(0, 250),
          referencia: lectura.referencia,
          banco: lectura.banco,
          origen: 'telegram',
          comprobanteUrl,
          estadoTelegram: 'pendiente_tipo',
          fechaMovimiento: new Date()
        })

        const detallesExtras = [
          lectura.banco ? `🏦 Banco: ${escaparHtml(lectura.banco)}` : null,
          lectura.referencia ? `🔢 Ref: <code>${escaparHtml(lectura.referencia)}</code>` : null
        ]
          .filter(Boolean)
          .join('\n')

        await enviarMensajeTelegram(
          chatId,
          `🧾 <b>Capture leído correctamente</b>\n\n` +
            `💵 Monto: <b>Bs. ${montoVes.toFixed(2)} ≈ $${montoUsd.toFixed(2)} USD</b>\n` +
            `📊 Tasa BCV: Bs. ${tasa.valorBsPorUsd.toFixed(2)}\n` +
            `📝 ${escaparHtml(descripcionFinal)}\n` +
            (detallesExtras ? `${detallesExtras}\n` : '') +
            `\n<b>Paso 1:</b> ¿Es un ingreso o un gasto?`,
          [
            [
              { text: '📥 Ingreso', callback_data: `tipo_${mov.id}_ingreso` },
              { text: '📤 Gasto', callback_data: `tipo_${mov.id}_gasto` }
            ],
            [{ text: '❌ Cancelar', callback_data: `cancelar_${mov.id}` }]
          ]
        )
      } catch (err: any) {
        await enviarMensajeTelegram(
          chatId,
          `⚠️ ${escaparHtml(err?.message || 'Error al procesar la captura.')}\nPuedes usar <code>/gasto</code> o <code>/ingreso</code> manualmente.`
        )
      }

      return { ok: true }
    }

    // D) Comando /start o /ayuda
    if (texto.toLowerCase() === '/start' || texto.toLowerCase() === '/ayuda') {
      await enviarMensajeTelegram(
        chatId,
        `👋 <b>Hola ${escaparHtml(usuario.nombre)}</b>, tu asistente de Finanzas está listo:\n\n` +
          `📸 Envía una <b>foto de capture</b> (con o sin texto) para registrarla automáticamente.\n` +
          `📥 <code>/ingreso 50$ Quincena</code>\n` +
          `📤 <code>/gasto 350bs Almuerzo</code>\n` +
          `⇄ <code>/transferir 15$ de Binance a BDV</code>\n` +
          `💰 <code>/saldo</code> — Ver saldos actuales a tasa BCV de hoy`
      )
      return { ok: true }
    }

    // E) Comando /saldo
    if (texto.toLowerCase().startsWith('/saldo')) {
      const [cuentas, tasa] = await Promise.all([
        CuentaFinanza.findAll({
          where: { usuarioId: usuario.id, activa: true },
          order: [
            ['esPrincipal', 'DESC'],
            ['nombre', 'ASC']
          ]
        }),
        obtenerTasaBcvActual()
      ])

      if (cuentas.length === 0) {
        await enviarMensajeTelegram(
          chatId,
          '💼 Aún no tienes cuentas registradas. Crea tus billeteras en la sección <b>Finanzas</b> de la web.'
        )
        return { ok: true }
      }

      let totalUsd = 0
      let totalVes = 0

      const lineas = cuentas.map((c) => {
        const saldo = Number(c.saldoActual)
        const eqUsd = c.moneda === 'VES' ? (tasa.valorBsPorUsd > 0 ? redondear2(saldo / tasa.valorBsPorUsd) : 0) : redondear2(saldo)
        const eqVes = c.moneda === 'VES' ? redondear2(saldo) : redondear2(saldo * tasa.valorBsPorUsd)
        totalUsd += eqUsd
        totalVes += eqVes

        if (c.moneda === 'VES') {
          return `${c.icono} <b>${escaparHtml(c.nombre)}</b>: Bs. ${saldo.toFixed(2)} <i>(≈ $${eqUsd.toFixed(2)})</i>`
        }
        return `${c.icono} <b>${escaparHtml(c.nombre)}</b>: $${saldo.toFixed(2)} ${c.moneda} <i>(≈ Bs. ${eqVes.toFixed(2)})</i>`
      })

      await enviarMensajeTelegram(
        chatId,
        `💰 <b>Tus Saldos Hoy</b>\n📊 Tasa BCV: <b>Bs. ${tasa.valorBsPorUsd.toFixed(2)}</b>\n\n` +
          `${lineas.join('\n')}\n\n` +
          `━━━━━━━━━━━━━━\n` +
          `🏦 <b>Total Consolidado:</b>\n` +
          `💵 <b>$${redondear2(totalUsd).toFixed(2)} USD</b>\n` +
          `🇻🇪 <b>Bs. ${redondear2(totalVes).toFixed(2)}</b>`
      )
      return { ok: true }
    }

    // F) Comandos /ingreso y /gasto
    if (texto.toLowerCase().startsWith('/ingreso') || texto.toLowerCase().startsWith('/gasto')) {
      const esIngreso = texto.toLowerCase().startsWith('/ingreso')
      const tipo: 'ingreso' | 'gasto' = esIngreso ? 'ingreso' : 'gasto'
      const partes = texto.split(/\s+/)
      const montoToken = partes[1]
      const descripcion = partes.slice(2).join(' ').trim() || (esIngreso ? 'Ingreso rápido' : 'Gasto rápido')

      if (!montoToken) {
        await enviarMensajeTelegram(
          chatId,
          `⚠️ Formato esperado:\n<code>/${tipo} 25$ Descripción</code> o <code>/${tipo} 800bs Descripción</code>`
        )
        return { ok: true }
      }

      const parsed = parsearMontoYMoneda(montoToken)
      if (!parsed) {
        await enviarMensajeTelegram(
          chatId,
          `⚠️ No reconocí el monto <b>${escaparHtml(montoToken)}</b>.\nEjemplo: <code>/${tipo} 150bs Café</code> o <code>/${tipo} 20$ Freelance</code>`
        )
        return { ok: true }
      }

      const tasa = await obtenerTasaBcvActual()
      const { montoUsd, montoVes } = calcularMontosBimoneda(parsed.monto, parsed.moneda, tasa.valorBsPorUsd)

      const mov = await MovimientoFinanza.create({
        usuarioId: usuario.id,
        cuentaId: null,
        cuentaDestinoId: null,
        categoriaId: null,
        tipo,
        montoOriginal: parsed.monto,
        monedaOriginal: parsed.moneda,
        tasaBcv: tasa.valorBsPorUsd,
        montoUsd,
        montoVes,
        descripcion: descripcion.slice(0, 250),
        origen: 'telegram',
        estadoTelegram: 'pendiente_categoria',
        fechaMovimiento: new Date()
      })

      const { textoExtra, filas } = await construirTecladoCategorias(usuario.id, mov.id, tipo)
      const etiquetaTipo = esIngreso ? '📥 Ingreso' : '📤 Gasto'

      await enviarMensajeTelegram(
        chatId,
        `<b>${etiquetaTipo}</b> · Bs. ${montoVes.toFixed(2)} ≈ <b>$${montoUsd.toFixed(2)} USD</b>\n` +
          `📊 Tasa BCV: Bs. ${tasa.valorBsPorUsd.toFixed(2)}\n` +
          `📝 ${escaparHtml(descripcion)}\n\n` +
          `<b>Paso 1:</b> Elige una categoría:${textoExtra}`,
        filas
      )
      return { ok: true }
    }

    // G) Comando /transferir <monto>[bs|$] de <origen> a <destino> [nota]
    if (texto.toLowerCase().startsWith('/transferir')) {
      const regex = /^\/transferir\s+(\S+)\s+de\s+(.+?)\s+a\s+(\S+)(?:\s+(.+))?$/i
      const match = texto.match(regex)

      if (!match) {
        await enviarMensajeTelegram(
          chatId,
          '⚠️ Formato esperado:\n<code>/transferir 20$ de Binance a BDV Cambio semanal</code>\n(Si el nombre de la cuenta destino tiene espacios, usa una palabra clave como BDV, Provincial, Efectivo, etc.)'
        )
        return { ok: true }
      }

      const parsed = parsearMontoYMoneda(match[1])
      if (!parsed) {
        await enviarMensajeTelegram(chatId, '⚠️ Monto inválido. Ejemplo: <code>20$</code> o <code>500bs</code>.')
        return { ok: true }
      }

      const nombreOrigen = match[2].trim()
      const nombreDestino = match[3].trim()
      const nota = (match[4] || '').trim() || `Transferencia ${nombreOrigen} → ${nombreDestino}`

      const cuentas = await CuentaFinanza.findAll({
        where: { usuarioId: usuario.id, activa: true }
      })

      const cuentaOrigen = buscarCuentaFlexible(cuentas, nombreOrigen)
      const cuentaDestino = buscarCuentaFlexible(cuentas, nombreDestino)

      if (!cuentaOrigen || !cuentaDestino) {
        const lista = cuentas.map((c) => `• ${c.nombre} (${c.moneda})`).join('\n') || 'Ninguna'
        await enviarMensajeTelegram(
          chatId,
          `⚠️ No encontré alguna de las cuentas indicadas.\n\n<b>Tus cuentas activas:</b>\n${escaparHtml(lista)}`
        )
        return { ok: true }
      }

      if (cuentaOrigen.id === cuentaDestino.id) {
        await enviarMensajeTelegram(chatId, '⚠️ La cuenta origen y destino deben ser diferentes.')
        return { ok: true }
      }

      const tasa = await obtenerTasaBcvActual()
      const { montoUsd, montoVes } = calcularMontosBimoneda(parsed.monto, parsed.moneda, tasa.valorBsPorUsd)
      const deltaOrigen = convertirAMonedaCuenta(parsed.monto, parsed.moneda, cuentaOrigen.moneda, tasa.valorBsPorUsd)
      const deltaDestino = convertirAMonedaCuenta(parsed.monto, parsed.moneda, cuentaDestino.moneda, tasa.valorBsPorUsd)

      await sequelize.transaction(async (t) => {
        cuentaOrigen.saldoActual = redondear2(Number(cuentaOrigen.saldoActual) - deltaOrigen)
        cuentaDestino.saldoActual = redondear2(Number(cuentaDestino.saldoActual) + deltaDestino)
        await cuentaOrigen.save({ transaction: t })
        await cuentaDestino.save({ transaction: t })

        await MovimientoFinanza.create(
          {
            usuarioId: usuario.id,
            cuentaId: cuentaOrigen.id,
            cuentaDestinoId: cuentaDestino.id,
            categoriaId: null,
            tipo: 'transferencia',
            montoOriginal: parsed.monto,
            monedaOriginal: parsed.moneda,
            tasaBcv: tasa.valorBsPorUsd,
            montoUsd,
            montoVes,
            descripcion: nota.slice(0, 250),
            origen: 'telegram',
            estadoTelegram: 'confirmado',
            fechaMovimiento: new Date()
          },
          { transaction: t }
        )
      })

      await enviarMensajeTelegram(
        chatId,
        `⇄ <b>¡Transferencia registrada!</b>\n\n` +
          `• Monto: <b>Bs. ${montoVes.toFixed(2)} ≈ $${montoUsd.toFixed(2)} USD</b>\n` +
          `• Desde: ${cuentaOrigen.icono} ${escaparHtml(cuentaOrigen.nombre)} (Nuevo saldo: ${Number(cuentaOrigen.saldoActual).toFixed(2)} ${cuentaOrigen.moneda})\n` +
          `• Hacia: ${cuentaDestino.icono} ${escaparHtml(cuentaDestino.nombre)} (Nuevo saldo: ${Number(cuentaDestino.saldoActual).toFixed(2)} ${cuentaDestino.moneda})\n` +
          `• Nota: ${escaparHtml(nota)}`
      )
      return { ok: true }
    }

    // Mensaje no reconocido
    await enviarMensajeTelegram(
      chatId,
      '🤖 Envía una <b>foto de capture</b> o usa:\n<code>/ingreso</code>, <code>/gasto</code>, <code>/transferir</code> o <code>/saldo</code>'
    )
    return { ok: true }
  } catch (err) {
    console.error('Error en webhook de Telegram:', err)
    return { ok: true }
  }
})
