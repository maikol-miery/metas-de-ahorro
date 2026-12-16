<script setup lang="ts">
import { ref, computed } from 'vue'
import { usarTiendaFinanzas } from '~/stores/usarTiendaFinanzas'

const emit = defineEmits<{
  (e: 'cerrar'): void
}>()

const tiendaFinanzas = usarTiendaFinanzas()

const procesando = ref(false)
const copiado = ref(false)
const error = ref<string | null>(null)

const comandoVincular = computed(() =>
  tiendaFinanzas.telegram.codigoVinculacion
    ? `/vincular ${tiendaFinanzas.telegram.codigoVinculacion}`
    : null
)

async function generarCodigo() {
  procesando.value = true
  error.value = null
  try {
    await tiendaFinanzas.generarCodigoTelegram()
  } catch (err: any) {
    error.value = err.data?.statusMessage || 'Error al generar el código'
  } finally {
    procesando.value = false
  }
}

async function copiarComando() {
  if (!comandoVincular.value) return
  try {
    await navigator.clipboard.writeText(comandoVincular.value)
    copiado.value = true
    setTimeout(() => (copiado.value = false), 2200)
  } catch {
    // Fallback
  }
}

async function desvincular() {
  if (!confirm('¿Seguro que deseas desvincular tu cuenta de Telegram?')) return
  procesando.value = true
  try {
    await tiendaFinanzas.desvincularTelegram()
  } catch (err: any) {
    error.value = err.data?.statusMessage || 'No se pudo desvincular'
  } finally {
    procesando.value = false
  }
}
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
    <div class="relative w-full max-w-md tarjeta-duo p-5 sm:p-6 max-h-[92vh] overflow-y-auto my-4">
      <button
        type="button"
        @click="emit('cerrar')"
        class="absolute top-4 right-4 w-9 h-9 rounded-xl bg-gray-100 dark:bg-duo-oscuro-fondo border-2 border-duo-claro-borde dark:border-duo-oscuro-borde border-b-4 active:border-b-0 active:translate-y-1 font-black text-gray-500 flex items-center justify-center"
      >
        ✕
      </button>

      <div class="mb-4 pr-10">
        <span class="text-3xl">🤖</span>
        <h2 class="text-xl font-black text-gray-900 dark:text-white mt-1">
          Conectar Bot de Telegram
        </h2>
        <p class="text-xs font-bold text-gray-400">
          Envía captures de Pago Móvil o comandos rápidos y el bot cargará tus propias cuentas y categorías.
        </p>
      </div>

      <div
        v-if="error"
        class="mb-3 p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 text-red-500 text-xs font-bold"
      >
        ⚠️ {{ error }}
      </div>

      <!-- Estado conectado -->
      <div
        v-if="tiendaFinanzas.telegram.vinculado"
        class="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border-2 border-duo-verde space-y-3 mb-4"
      >
        <div class="flex items-center gap-2">
          <span class="text-2xl">✅</span>
          <div>
            <p class="text-sm font-black text-duo-verde">¡Telegram Vinculado!</p>
            <p class="text-xs font-bold text-gray-500 dark:text-gray-300">
              Tu cuenta está conectada y lista para recibir captures y comandos.
            </p>
          </div>
        </div>

        <button
          type="button"
          @click="desvincular"
          :disabled="procesando"
          class="w-full py-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border-2 border-red-300 dark:border-red-800 border-b-4 active:border-b-0 active:translate-y-1 text-red-500 font-black text-xs transition-all"
        >
          Desvincular Telegram
        </button>
      </div>

      <!-- Estado NO conectado -->
      <div v-else class="space-y-3 mb-4">
        <div
          v-if="comandoVincular"
          class="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/30 border-2 border-duo-azul-sombra space-y-2.5 text-center"
        >
          <p class="text-xs font-bold text-gray-600 dark:text-gray-300">
            Envía este comando exacto al bot en Telegram:
          </p>
          <div class="p-3 rounded-xl bg-white dark:bg-duo-oscuro-tarjeta border-2 border-duo-azul font-mono font-black text-base text-duo-azul select-all">
            {{ comandoVincular }}
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              @click="copiarComando"
              class="boton-duo-azul flex-1 py-2.5 text-xs border-b-4 active:border-b-0 active:translate-y-1"
            >
              {{ copiado ? '✓ ¡Copiado!' : '📋 Copiar Comando' }}
            </button>
            <button
              type="button"
              @click="generarCodigo"
              :disabled="procesando"
              class="boton-duo-blanco px-3 py-2.5 text-xs border-b-4 active:border-b-0 active:translate-y-1"
              title="Generar nuevo código"
            >
              🔄
            </button>
          </div>
        </div>

        <button
          v-else
          type="button"
          @click="generarCodigo"
          :disabled="procesando"
          class="w-full py-3.5 boton-duo-azul text-sm border-b-4 active:border-b-0 active:translate-y-1"
        >
          {{ procesando ? 'Generando...' : '🔑 Generar Código de Vinculación' }}
        </button>
      </div>

      <!-- Guía rápida de comandos -->
      <div class="p-3.5 rounded-2xl bg-gray-50 dark:bg-duo-oscuro-fondo border-2 border-duo-claro-borde dark:border-duo-oscuro-borde space-y-2 text-xs">
        <p class="font-black text-gray-800 dark:text-white">📚 ¿Qué puedes enviarle al bot?</p>
        <ul class="space-y-1.5 font-bold text-gray-500 dark:text-duo-oscuro-muted">
          <li>📸 <strong>Foto de capture:</strong> Lee monto, banco y referencia automáticamente con IA.</li>
          <li>📥 <code class="text-duo-verde">/ingreso 50$ Quincena</code> o <code class="text-duo-verde">/ingreso 1200bs Venta</code></li>
          <li>📤 <code class="text-duo-rojo">/gasto 350bs Almuerzo</code></li>
          <li>⇄ <code class="text-duo-azul">/transferir 10$ de Binance a BDV</code></li>
          <li>💰 <code class="text-duo-naranja">/saldo</code> — Saldos recalculados a tasa BCV de hoy.</li>
        </ul>
      </div>
    </div>
  </div>
</template>
