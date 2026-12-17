<script setup lang="ts">
import { ref, computed, watch, watchEffect } from 'vue'
import { usarTiendaFinanzas, type MovimientoFinanzaInfo } from '~/stores/usarTiendaFinanzas'

const props = defineProps<{
  tipoInicial: 'ingreso' | 'gasto' | 'transferencia'
  movimientoEditar?: MovimientoFinanzaInfo | null
}>()

const emit = defineEmits<{
  (e: 'cerrar'): void
  (e: 'registrado'): void
}>()

const tiendaFinanzas = usarTiendaFinanzas()
const esEdicion = computed(() => !!props.movimientoEditar)

const tipo = ref<'ingreso' | 'gasto' | 'transferencia'>(props.tipoInicial)
const cuentaId = ref<number | ''>(tiendaFinanzas.cuentas[0]?.id || '')
const cuentaDestinoId = ref<number | ''>(tiendaFinanzas.cuentas[1]?.id || '')
const categoriaId = ref<number | ''>('')
const montoOriginal = ref<number | null>(null)
const monedaOriginal = ref<'VES' | 'USD' | 'USDT'>(tiendaFinanzas.cuentas[0]?.moneda || 'VES')
const descripcion = ref('')
const referencia = ref('')
const guardando = ref(false)
const error = ref<string | null>(null)

const tasaBcv = computed(() =>
  esEdicion.value && props.movimientoEditar?.tasaBcv
    ? Number(props.movimientoEditar.tasaBcv)
    : tiendaFinanzas.tasa?.valorBsPorUsd || 0
)

watchEffect(() => {
  if (props.movimientoEditar) {
    tipo.value = props.movimientoEditar.tipo
    cuentaId.value = props.movimientoEditar.cuentaId || tiendaFinanzas.cuentas[0]?.id || ''
    cuentaDestinoId.value = props.movimientoEditar.cuentaDestinoId || ''
    categoriaId.value = props.movimientoEditar.categoriaId || ''
    montoOriginal.value = Number(props.movimientoEditar.montoOriginal)
    monedaOriginal.value = props.movimientoEditar.monedaOriginal
    descripcion.value = props.movimientoEditar.descripcion
    referencia.value = props.movimientoEditar.referencia || ''
  }
})

// Al cambiar de cuenta origen en creación, sugerir su moneda nativa
watch(cuentaId, (nuevaId) => {
  if (esEdicion.value) return
  const cta = tiendaFinanzas.cuentas.find((c) => c.id === Number(nuevaId))
  if (cta) {
    monedaOriginal.value = cta.moneda
  }
})

watch(tipo, () => {
  categoriaId.value = ''
})

const categoriasDisponibles = computed(() => {
  if (tipo.value === 'ingreso') return tiendaFinanzas.categoriasIngreso
  if (tipo.value === 'gasto') return tiendaFinanzas.categoriasGasto
  return []
})

const equivalentePreview = computed(() => {
  const m = Number(montoOriginal.value) || 0
  if (m <= 0 || tasaBcv.value <= 0) return null

  if (monedaOriginal.value === 'VES') {
    return {
      texto: `≈ $${(m / tasaBcv.value).toFixed(2)} USD`,
      tasa: `Tasa BCV: Bs. ${tasaBcv.value.toFixed(2)}`
    }
  }
  return {
    texto: `≈ Bs. ${(m * tasaBcv.value).toFixed(2)}`,
    tasa: `Tasa BCV: Bs. ${tasaBcv.value.toFixed(2)}`
  }
})

async function guardar() {
  error.value = null

  if (!cuentaId.value) {
    error.value = 'Selecciona una cuenta'
    return
  }
  if (tipo.value === 'transferencia') {
    if (!cuentaDestinoId.value) {
      error.value = 'Selecciona una cuenta destino'
      return
    }
    if (cuentaDestinoId.value === cuentaId.value) {
      error.value = 'La cuenta origen y la cuenta destino deben ser diferentes'
      return
    }
  }
  if (!montoOriginal.value || montoOriginal.value <= 0) {
    error.value = 'Ingresa un monto válido mayor a 0'
    return
  }
  if (!descripcion.value.trim()) {
    error.value = 'Ingresa una breve descripción'
    return
  }

  guardando.value = true
  try {
    const payload = {
      cuentaId: Number(cuentaId.value),
      cuentaDestinoId: tipo.value === 'transferencia' ? Number(cuentaDestinoId.value) : null,
      categoriaId: tipo.value !== 'transferencia' && categoriaId.value ? Number(categoriaId.value) : null,
      tipo: tipo.value,
      montoOriginal: Number(montoOriginal.value),
      monedaOriginal: monedaOriginal.value,
      descripcion: descripcion.value.trim(),
      referencia: referencia.value.trim() || null
    }

    if (esEdicion.value && props.movimientoEditar) {
      await tiendaFinanzas.editarMovimiento(props.movimientoEditar.id, payload)
    } else {
      await tiendaFinanzas.registrarMovimiento(payload)
    }
    emit('registrado')
  } catch (err: any) {
    error.value = err.data?.statusMessage || err.message || 'Error al guardar el movimiento'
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

      <h2 class="text-xl font-black text-gray-900 dark:text-white pr-10 mb-3">
        {{
          esEdicion
            ? '✏️ Editar Movimiento'
            : tipo === 'ingreso'
              ? '📥 Registrar Ingreso'
              : tipo === 'gasto'
                ? '📤 Registrar Gasto'
                : '⇄ Transferir entre Cuentas'
        }}
      </h2>

      <!-- Selector rápido de tipo -->
      <div class="grid grid-cols-3 gap-1.5 mb-4">
        <button
          type="button"
          @click="tipo = 'ingreso'"
          :class="[
            'py-2 rounded-xl border-2 text-xs font-black border-b-4 active:border-b-0 active:translate-y-1',
            tipo === 'ingreso' ? 'boton-duo-verde' : 'boton-duo-blanco'
          ]"
        >
          + Ingreso
        </button>
        <button
          type="button"
          @click="tipo = 'gasto'"
          :class="[
            'py-2 rounded-xl border-2 text-xs font-black border-b-4 active:border-b-0 active:translate-y-1',
            tipo === 'gasto' ? 'bg-duo-rojo text-white border-duo-rojo-sombra' : 'boton-duo-blanco'
          ]"
        >
          - Gasto
        </button>
        <button
          type="button"
          @click="tipo = 'transferencia'"
          :class="[
            'py-2 rounded-xl border-2 text-xs font-black border-b-4 active:border-b-0 active:translate-y-1',
            tipo === 'transferencia' ? 'boton-duo-azul' : 'boton-duo-blanco'
          ]"
        >
          ⇄ Transferir
        </button>
      </div>

      <div
        v-if="tiendaFinanzas.cuentas.length === 0"
        class="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border-2 border-duo-amarillo-sombra text-xs font-bold text-amber-800 dark:text-amber-300 text-center"
      >
        Primero crea al menos una cuenta/billetera para registrar movimientos.
      </div>

      <template v-else>
        <div
          v-if="error"
          class="mb-3 p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border-2 border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 text-xs font-black"
        >
          ⚠️ {{ error }}
        </div>

        <form @submit.prevent="guardar" class="space-y-3.5">
          <!-- Monto y Moneda -->
          <div class="grid grid-cols-3 gap-2">
            <div class="col-span-2">
              <label class="block text-xs font-black uppercase text-gray-500 mb-1">Monto *</label>
              <input
                v-model.number="montoOriginal"
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="0.00"
                class="w-full px-3.5 py-2.5 rounded-2xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-black text-lg text-gray-900 dark:text-white focus:outline-none focus:border-duo-verde"
              />
            </div>
            <div>
              <label class="block text-xs font-black uppercase text-gray-500 mb-1">Moneda</label>
              <select
                v-model="monedaOriginal"
                class="w-full px-2.5 py-2.5 h-[48px] rounded-2xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-black text-sm text-gray-900 dark:text-white"
              >
                <option value="VES">Bs.</option>
                <option value="USD">USD</option>
                <option value="USDT">USDT</option>
              </select>
            </div>
          </div>

          <!-- Conversión congelada preview -->
          <div
            v-if="equivalentePreview"
            class="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-duo-azul-sombra/40 flex items-center justify-between text-xs"
          >
            <span class="font-black text-duo-azul">{{ equivalentePreview.texto }}</span>
            <span class="font-bold text-gray-500 dark:text-gray-400">{{ equivalentePreview.tasa }}</span>
          </div>

          <!-- Cuenta Origen -->
          <div>
            <label class="block text-xs font-black uppercase text-gray-500 mb-1">
              {{ tipo === 'transferencia' ? 'Cuenta Origen *' : 'Cuenta / Billetera *' }}
            </label>
            <select
              v-model="cuentaId"
              required
              class="w-full px-3.5 py-2.5 rounded-2xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-bold text-sm text-gray-900 dark:text-white"
            >
              <option v-for="c in tiendaFinanzas.cuentas" :key="c.id" :value="c.id">
                {{ c.icono }} {{ c.nombre }} ({{ c.moneda }} · {{ c.saldoActual.toFixed(2) }})
              </option>
            </select>
          </div>

          <!-- Cuenta Destino (solo transferencias) -->
          <div v-if="tipo === 'transferencia'">
            <label class="block text-xs font-black uppercase text-gray-500 mb-1">
              Cuenta Destino *
            </label>
            <select
              v-model="cuentaDestinoId"
              required
              class="w-full px-3.5 py-2.5 rounded-2xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-bold text-sm text-gray-900 dark:text-white"
            >
              <option value="" disabled>Elige la cuenta destino...</option>
              <option
                v-for="c in tiendaFinanzas.cuentas.filter((x) => x.id !== Number(cuentaId))"
                :key="c.id"
                :value="c.id"
              >
                {{ c.icono }} {{ c.nombre }} ({{ c.moneda }})
              </option>
            </select>
            <p class="text-[11px] font-bold text-gray-400 mt-1">
              Las transferencias internas no alteran tus ingresos ni gastos del mes.
            </p>
          </div>

          <!-- Categoría (solo ingreso/gasto) -->
          <div v-else>
            <label class="block text-xs font-black uppercase text-gray-500 mb-1">
              Categoría (Opcional)
            </label>
            <select
              v-model="categoriaId"
              class="w-full px-3.5 py-2.5 rounded-2xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-bold text-sm text-gray-900 dark:text-white"
            >
              <option value="">🏷️ Sin categoría</option>
              <option v-for="cat in categoriasDisponibles" :key="cat.id" :value="cat.id">
                {{ cat.icono }} {{ cat.nombre }}
              </option>
            </select>
          </div>

          <!-- Descripción -->
          <div>
            <label class="block text-xs font-black uppercase text-gray-500 mb-1">Descripción *</label>
            <input
              v-model="descripcion"
              type="text"
              required
              :placeholder="
                tipo === 'ingreso'
                  ? 'Ej. Pago de quincena, venta...'
                  : tipo === 'gasto'
                    ? 'Ej. Almuerzo, gasolina moto...'
                    : 'Ej. Recarga para Pago Móvil...'
              "
              class="w-full px-3.5 py-2.5 rounded-2xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-bold text-xs text-gray-900 dark:text-white focus:outline-none focus:border-duo-verde"
            />
          </div>

          <!-- Referencia opcional -->
          <div>
            <label class="block text-xs font-black uppercase text-gray-500 mb-1">
              Referencia Bancaria (Opcional)
            </label>
            <input
              v-model="referencia"
              type="text"
              placeholder="Ej. 00458912"
              class="w-full px-3.5 py-2 rounded-2xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-mono font-bold text-xs text-gray-900 dark:text-white"
            />
          </div>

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
              :class="[
                'flex-1 py-3 text-xs rounded-2xl font-extrabold border-2 border-b-4 active:border-b-0 active:translate-y-1 flex items-center justify-center gap-1.5 transition-all',
                tipo === 'ingreso'
                  ? 'boton-duo-verde'
                  : tipo === 'gasto'
                    ? 'bg-duo-rojo text-white border-duo-rojo-sombra'
                    : 'boton-duo-azul'
              ]"
            >
              <span v-if="guardando" class="animate-spin">⏳</span>
              <span>{{ esEdicion ? 'Guardar Cambios' : 'Confirmar' }}</span>
            </button>
          </div>
        </form>
      </template>
    </div>
  </div>
</template>
