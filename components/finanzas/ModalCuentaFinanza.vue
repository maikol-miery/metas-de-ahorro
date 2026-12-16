<script setup lang="ts">
import { ref, computed, watchEffect } from 'vue'
import { usarTiendaFinanzas, type CuentaFinanzaInfo } from '~/stores/usarTiendaFinanzas'

const props = defineProps<{
  cuentaEditar?: CuentaFinanzaInfo | null
}>()

const emit = defineEmits<{
  (e: 'cerrar'): void
  (e: 'guardada'): void
}>()

const tiendaFinanzas = usarTiendaFinanzas()
const esEdicion = computed(() => !!props.cuentaEditar)

const nombre = ref('')
const proposito = ref('')
const moneda = ref<'VES' | 'USD' | 'USDT'>('VES')
const saldoActual = ref<number>(0)
const icono = ref('🏦')
const color = ref('#90AD2E')
const esPrincipal = ref(false)
const guardando = ref(false)
const error = ref<string | null>(null)

const iconosSugeridos = ['🏦', '💳', '💵', '🟡', '📱', '🐷', '💼', '🪙']
const coloresSugeridos = ['#90AD2E', '#3B82F6', '#E11D48', '#E6A823', '#9333EA', '#0D9488']

watchEffect(() => {
  if (props.cuentaEditar) {
    nombre.value = props.cuentaEditar.nombre
    proposito.value = props.cuentaEditar.proposito || ''
    moneda.value = props.cuentaEditar.moneda
    saldoActual.value = Number(props.cuentaEditar.saldoActual)
    icono.value = props.cuentaEditar.icono || '🏦'
    color.value = props.cuentaEditar.color || '#90AD2E'
    esPrincipal.value = props.cuentaEditar.esPrincipal
  }
})

async function guardar() {
  error.value = null
  if (!nombre.value.trim()) {
    error.value = 'Ingresa el nombre de la billetera o cuenta'
    return
  }

  guardando.value = true
  try {
    if (esEdicion.value && props.cuentaEditar) {
      await tiendaFinanzas.editarCuenta(props.cuentaEditar.id, {
        nombre: nombre.value.trim(),
        proposito: proposito.value.trim(),
        moneda: moneda.value,
        saldoActual: Number(saldoActual.value) || 0,
        icono: icono.value,
        color: color.value,
        esPrincipal: esPrincipal.value
      })
    } else {
      await tiendaFinanzas.crearCuenta({
        nombre: nombre.value.trim(),
        proposito: proposito.value.trim(),
        moneda: moneda.value,
        saldoActual: Number(saldoActual.value) || 0,
        icono: icono.value,
        color: color.value,
        esPrincipal: esPrincipal.value
      })
    }
    emit('guardada')
  } catch (err: any) {
    error.value = err.data?.statusMessage || err.message || 'Error al guardar la cuenta'
  } finally {
    guardando.value = false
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
        <span class="text-3xl">{{ icono }}</span>
        <h2 class="text-xl font-black text-gray-900 dark:text-white mt-1">
          {{ esEdicion ? 'Editar Cuenta / Billetera' : 'Nueva Cuenta / Billetera' }}
        </h2>
        <p class="text-xs font-bold text-gray-400">
          Configura tu cuenta bancaria, efectivo o billetera digital.
        </p>
      </div>

      <div
        v-if="error"
        class="mb-4 p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border-2 border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 text-xs font-black"
      >
        ⚠️ {{ error }}
      </div>

      <form @submit.prevent="guardar" class="space-y-4">
        <div>
          <label class="block text-xs font-black uppercase tracking-wider text-gray-500 mb-1">
            Nombre de la Cuenta *
          </label>
          <input
            v-model="nombre"
            type="text"
            required
            placeholder="Ej. Banco de Venezuela, Binance, Efectivo..."
            class="w-full px-3.5 py-2.5 rounded-2xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-bold text-sm text-gray-900 dark:text-white focus:outline-none focus:border-duo-verde"
          />
        </div>

        <div>
          <label class="block text-xs font-black uppercase tracking-wider text-gray-500 mb-1">
            Propósito (Opcional)
          </label>
          <input
            v-model="proposito"
            type="text"
            placeholder="Ej. Gastos diarios, Transporte, Ahorros..."
            class="w-full px-3.5 py-2.5 rounded-2xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-bold text-xs text-gray-900 dark:text-white focus:outline-none focus:border-duo-verde"
          />
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-black uppercase tracking-wider text-gray-500 mb-1">
              Moneda Nativa *
            </label>
            <select
              v-model="moneda"
              class="w-full px-3 py-2.5 rounded-2xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-black text-sm text-gray-900 dark:text-white focus:outline-none focus:border-duo-verde"
            >
              <option value="VES">VES (Bs.)</option>
              <option value="USD">USD ($)</option>
              <option value="USDT">USDT (Crypto)</option>
            </select>
          </div>

          <div>
            <label class="block text-xs font-black uppercase tracking-wider text-gray-500 mb-1">
              {{ esEdicion ? 'Saldo Actual' : 'Saldo Inicial' }}
            </label>
            <input
              v-model.number="saldoActual"
              type="number"
              step="0.01"
              class="w-full px-3 py-2.5 rounded-2xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-black text-sm text-gray-900 dark:text-white focus:outline-none focus:border-duo-verde"
            />
          </div>
        </div>

        <!-- Selector de Icono -->
        <div>
          <label class="block text-xs font-black uppercase tracking-wider text-gray-500 mb-1.5">
            Ícono
          </label>
          <div class="flex items-center gap-1.5 flex-wrap">
            <button
              v-for="ic in iconosSugeridos"
              :key="ic"
              type="button"
              @click="icono = ic"
              :class="[
                'w-9 h-9 rounded-xl border-2 text-lg flex items-center justify-center transition-all',
                icono === ic
                  ? 'border-duo-verde bg-emerald-50 dark:bg-emerald-950/40 scale-105'
                  : 'border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo'
              ]"
            >
              {{ ic }}
            </button>
          </div>
        </div>

        <!-- Selector de Color -->
        <div>
          <label class="block text-xs font-black uppercase tracking-wider text-gray-500 mb-1.5">
            Color
          </label>
          <div class="flex items-center gap-2">
            <button
              v-for="col in coloresSugeridos"
              :key="col"
              type="button"
              @click="color = col"
              :class="[
                'w-8 h-8 rounded-xl border-2 border-b-4 transition-all',
                color === col ? 'ring-2 ring-black dark:ring-white ring-offset-2 scale-110' : 'opacity-80'
              ]"
              :style="{ backgroundColor: col, borderColor: 'rgba(0,0,0,0.2)' }"
            ></button>
          </div>
        </div>

        <!-- Es Principal -->
        <label class="flex items-center justify-between p-3 rounded-2xl bg-gray-50 dark:bg-duo-oscuro-fondo border-2 border-duo-claro-borde dark:border-duo-oscuro-borde cursor-pointer">
          <div>
            <span class="text-xs font-black text-gray-900 dark:text-white block">★ Cuenta Principal</span>
            <span class="text-[11px] font-bold text-gray-400">Aparece primero al registrar movimientos</span>
          </div>
          <input v-model="esPrincipal" type="checkbox" class="w-5 h-5 accent-duo-verde" />
        </label>

        <div class="flex items-center gap-2 pt-2">
          <button
            type="button"
            @click="emit('cerrar')"
            class="boton-duo-blanco flex-1 py-3 text-xs border-b-4 active:border-b-0 active:translate-y-1"
          >
            Cancelar
          </button>
          <button
            type="submit"
            :disabled="guardando"
            class="boton-duo-verde flex-1 py-3 text-xs border-b-4 active:border-b-0 active:translate-y-1 flex items-center justify-center gap-1.5"
          >
            <span v-if="guardando" class="animate-spin">⏳</span>
            <span>{{ esEdicion ? 'Guardar Cambios' : 'Crear Cuenta' }}</span>
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
