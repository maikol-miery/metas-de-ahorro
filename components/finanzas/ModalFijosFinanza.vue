<script setup lang="ts">
import { ref } from 'vue'
import {
  usarTiendaFinanzas,
  type IngresoFijoInfo,
  type EgresoFijoInfo
} from '~/stores/usarTiendaFinanzas'

const emit = defineEmits<{
  (e: 'cerrar'): void
}>()

const tiendaFinanzas = usarTiendaFinanzas()

const tab = ref<'ingresos' | 'egresos'>('ingresos')
const editandoId = ref<number | null>(null)
const titulo = ref('')
const monto = ref<number | null>(null)
const moneda = ref<'VES' | 'USD'>('USD')
const frecuencia = ref<'semanal' | 'quincenal' | 'mensual'>('quincenal')
const diaEsperado = ref<number>(15)
const cuentaId = ref<number | ''>(tiendaFinanzas.cuentas[0]?.id || '')
const categoriaId = ref<number | ''>('')
const guardando = ref(false)
const error = ref<string | null>(null)

function iniciarEdicionIngreso(ing: IngresoFijoInfo) {
  tab.value = 'ingresos'
  editandoId.value = ing.id
  titulo.value = ing.titulo
  monto.value = Number(ing.montoEsperado)
  moneda.value = ing.moneda
  frecuencia.value = ing.frecuencia
  diaEsperado.value = ing.diaEsperado
  cuentaId.value = ing.cuentaId
  categoriaId.value = ing.categoriaId || ''
}

function iniciarEdicionEgreso(eg: EgresoFijoInfo) {
  tab.value = 'egresos'
  editandoId.value = eg.id
  titulo.value = eg.titulo
  monto.value = Number(eg.montoEstimado)
  moneda.value = eg.moneda
  diaEsperado.value = eg.diaEsperado
  cuentaId.value = eg.cuentaId
  categoriaId.value = eg.categoriaId || ''
}

function cancelarEdicion() {
  editandoId.value = null
  titulo.value = ''
  monto.value = null
  categoriaId.value = ''
}

async function crearOEditarFijo() {
  error.value = null
  if (!titulo.value.trim() || !monto.value || monto.value <= 0 || !cuentaId.value) {
    error.value = 'Completa el título, monto y cuenta'
    return
  }

  guardando.value = true
  try {
    if (tab.value === 'ingresos') {
      const payload = {
        cuentaId: Number(cuentaId.value),
        categoriaId: categoriaId.value ? Number(categoriaId.value) : null,
        titulo: titulo.value.trim(),
        montoEsperado: Number(monto.value),
        moneda: moneda.value,
        frecuencia: frecuencia.value,
        diaEsperado: Number(diaEsperado.value) || 15
      }
      if (editandoId.value) {
        await tiendaFinanzas.editarIngresoFijo(editandoId.value, payload)
      } else {
        await tiendaFinanzas.crearIngresoFijo(payload)
      }
    } else {
      const payload = {
        cuentaId: Number(cuentaId.value),
        categoriaId: categoriaId.value ? Number(categoriaId.value) : null,
        titulo: titulo.value.trim(),
        montoEstimado: Number(monto.value),
        moneda: moneda.value,
        diaEsperado: Number(diaEsperado.value) || 1
      }
      if (editandoId.value) {
        await tiendaFinanzas.editarEgresoFijo(editandoId.value, payload)
      } else {
        await tiendaFinanzas.crearEgresoFijo(payload)
      }
    }
    cancelarEdicion()
  } catch (err: any) {
    error.value = err.data?.statusMessage || err.message || 'Error al guardar'
  } finally {
    guardando.value = false
  }
}

async function desactivarIngreso(id: number) {
  if (!confirm('¿Desactivar este ingreso fijo?')) return
  await tiendaFinanzas.eliminarIngresoFijo(id)
}

async function desactivarEgreso(id: number) {
  if (!confirm('¿Desactivar este egreso fijo?')) return
  await tiendaFinanzas.eliminarEgresoFijo(id)
}
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
    <div class="relative w-full max-w-lg tarjeta-duo p-5 sm:p-6 max-h-[92vh] overflow-y-auto my-4">
      <button
        type="button"
        @click="emit('cerrar')"
        class="absolute top-4 right-4 w-9 h-9 rounded-xl bg-gray-100 dark:bg-duo-oscuro-fondo border-2 border-duo-claro-borde dark:border-duo-oscuro-borde border-b-4 active:border-b-0 active:translate-y-1 font-black text-gray-500 flex items-center justify-center"
      >
        ✕
      </button>

      <div class="mb-4 pr-10">
        <span class="text-3xl">📅</span>
        <h2 class="text-xl font-black text-gray-900 dark:text-white mt-1">
          Ingresos y Egresos Fijos
        </h2>
        <p class="text-xs font-bold text-gray-400">
          Programa cobros recurrentes (ej. quincena) y gastos fijos (ej. mantenimiento, internet).
        </p>
      </div>

      <div class="grid grid-cols-2 gap-2 mb-4">
        <button
          type="button"
          @click="tab = 'ingresos'; moneda = 'USD'; cancelarEdicion()"
          :class="[
            'py-2.5 rounded-2xl border-2 text-xs font-black border-b-4 active:border-b-0 active:translate-y-1',
            tab === 'ingresos' ? 'boton-duo-verde' : 'boton-duo-blanco'
          ]"
        >
          📥 Ingresos Fijos ({{ tiendaFinanzas.ingresosFijos.length }})
        </button>
        <button
          type="button"
          @click="tab = 'egresos'; moneda = 'VES'; cancelarEdicion()"
          :class="[
            'py-2.5 rounded-2xl border-2 text-xs font-black border-b-4 active:border-b-0 active:translate-y-1',
            tab === 'egresos' ? 'boton-duo-amarillo' : 'boton-duo-blanco'
          ]"
        >
          📤 Egresos Fijos ({{ tiendaFinanzas.egresosFijos.length }})
        </button>
      </div>

      <div
        v-if="tiendaFinanzas.cuentas.length === 0"
        class="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border-2 border-duo-amarillo-sombra text-xs font-bold text-amber-800 dark:text-amber-300 text-center"
      >
        Primero crea al menos una cuenta/billetera para asociar tus ingresos y egresos fijos.
      </div>

      <template v-else>
        <div
          v-if="error"
          class="mb-3 p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 text-red-500 text-xs font-bold"
        >
          ⚠️ {{ error }}
        </div>

        <form
          @submit.prevent="crearOEditarFijo"
          class="p-3.5 rounded-2xl bg-gray-50 dark:bg-duo-oscuro-fondo border-2 border-duo-claro-borde dark:border-duo-oscuro-borde space-y-3 mb-4"
        >
          <input
            v-model="titulo"
            type="text"
            required
            :placeholder="tab === 'ingresos' ? 'Ej. Quincena laboral, Streaming...' : 'Ej. Mantenimiento BDV, Internet...'"
            class="w-full px-3 py-2 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-white dark:bg-duo-oscuro-tarjeta font-bold text-xs text-gray-900 dark:text-white"
          />

          <div class="grid grid-cols-3 gap-2">
            <input
              v-model.number="monto"
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="Monto"
              class="px-3 py-2 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-white dark:bg-duo-oscuro-tarjeta font-black text-xs text-gray-900 dark:text-white"
            />
            <select
              v-model="moneda"
              class="px-2 py-2 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-white dark:bg-duo-oscuro-tarjeta font-black text-xs text-gray-900 dark:text-white"
            >
              <option value="USD">USD ($)</option>
              <option value="VES">VES (Bs.)</option>
            </select>
            <input
              v-model.number="diaEsperado"
              type="number"
              min="1"
              max="31"
              required
              title="Día esperado del mes (o 1-7 si es semanal)"
              placeholder="Día (1-31)"
              class="px-3 py-2 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-white dark:bg-duo-oscuro-tarjeta font-black text-xs text-gray-900 dark:text-white"
            />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              v-if="tab === 'ingresos'"
              v-model="frecuencia"
              class="px-3 py-2 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-white dark:bg-duo-oscuro-tarjeta font-bold text-xs text-gray-900 dark:text-white"
            >
              <option value="quincenal">Frecuencia: Quincenal</option>
              <option value="mensual">Frecuencia: Mensual</option>
              <option value="semanal">Frecuencia: Semanal (Día 1-7)</option>
            </select>

            <select
              v-model="cuentaId"
              required
              class="px-3 py-2 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-white dark:bg-duo-oscuro-tarjeta font-bold text-xs text-gray-900 dark:text-white"
            >
              <option v-for="c in tiendaFinanzas.cuentas" :key="c.id" :value="c.id">
                {{ c.icono }} {{ c.nombre }} ({{ c.moneda }})
              </option>
            </select>

            <select
              v-model="categoriaId"
              class="px-3 py-2 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-white dark:bg-duo-oscuro-tarjeta font-bold text-xs text-gray-900 dark:text-white"
            >
              <option value="">🏷️ Sin categoría</option>
              <option
                v-for="cat in (tab === 'ingresos' ? tiendaFinanzas.categoriasIngreso : tiendaFinanzas.categoriasGasto)"
                :key="cat.id"
                :value="cat.id"
              >
                {{ cat.icono }} {{ cat.nombre }}
              </option>
            </select>
          </div>

          <div class="flex gap-2">
            <button
              v-if="editandoId"
              type="button"
              @click="cancelarEdicion"
              class="boton-duo-blanco px-3 py-2.5 text-xs border-b-4 active:border-b-0 active:translate-y-1"
            >
              Cancelar
            </button>
            <button
              type="submit"
              :disabled="guardando"
              class="flex-1 py-2.5 boton-duo-verde text-xs border-b-4 active:border-b-0 active:translate-y-1"
            >
              {{
                guardando
                  ? 'Guardando...'
                  : editandoId
                    ? 'Guardar Cambios'
                    : tab === 'ingresos'
                      ? '+ Programar Ingreso Fijo'
                      : '+ Programar Egreso Fijo'
              }}
            </button>
          </div>
        </form>

        <!-- Listado actual -->
        <div class="space-y-2 max-h-52 overflow-y-auto pr-1">
          <template v-if="tab === 'ingresos'">
            <div v-if="tiendaFinanzas.ingresosFijos.length === 0" class="text-center py-4 text-xs font-bold text-gray-400">
              No tienes ingresos fijos programados.
            </div>
            <div
              v-for="ing in tiendaFinanzas.ingresosFijos"
              :key="ing.id"
              class="p-3 rounded-2xl bg-white dark:bg-duo-oscuro-fondo border-2 border-duo-claro-borde dark:border-duo-oscuro-borde flex items-center justify-between gap-2"
            >
              <div class="min-w-0">
                <p class="text-xs font-black text-gray-900 dark:text-white truncate">{{ ing.titulo }}</p>
                <p class="text-[11px] font-bold text-gray-400">
                  {{ ing.moneda === 'VES' ? 'Bs.' : '$' }}{{ ing.montoEsperado.toFixed(2) }} · {{ ing.frecuencia }} (día {{ ing.diaEsperado }}) · {{ ing.cuenta?.nombre }}
                </p>
              </div>
              <div class="flex items-center gap-1 flex-shrink-0">
                <button
                  type="button"
                  @click="iniciarEdicionIngreso(ing)"
                  class="w-8 h-8 rounded-xl bg-gray-100 dark:bg-duo-oscuro-tarjeta border border-duo-claro-borde dark:border-duo-oscuro-borde text-xs"
                  title="Editar"
                >
                  ✏️
                </button>
                <button
                  type="button"
                  @click="desactivarIngreso(ing.id)"
                  class="w-8 h-8 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs text-red-500"
                  title="Eliminar"
                >
                  🗑️
                </button>
              </div>
            </div>
          </template>

          <template v-else>
            <div v-if="tiendaFinanzas.egresosFijos.length === 0" class="text-center py-4 text-xs font-bold text-gray-400">
              No tienes egresos fijos programados.
            </div>
            <div
              v-for="eg in tiendaFinanzas.egresosFijos"
              :key="eg.id"
              class="p-3 rounded-2xl bg-white dark:bg-duo-oscuro-fondo border-2 border-duo-claro-borde dark:border-duo-oscuro-borde flex items-center justify-between gap-2"
            >
              <div class="min-w-0">
                <p class="text-xs font-black text-gray-900 dark:text-white truncate">{{ eg.titulo }}</p>
                <p class="text-[11px] font-bold text-gray-400">
                  {{ eg.moneda === 'VES' ? 'Bs.' : '$' }}{{ eg.montoEstimado.toFixed(2) }} · día {{ eg.diaEsperado }} · {{ eg.cuenta?.nombre }}
                </p>
              </div>
              <div class="flex items-center gap-1 flex-shrink-0">
                <button
                  type="button"
                  @click="iniciarEdicionEgreso(eg)"
                  class="w-8 h-8 rounded-xl bg-gray-100 dark:bg-duo-oscuro-tarjeta border border-duo-claro-borde dark:border-duo-oscuro-borde text-xs"
                  title="Editar"
                >
                  ✏️
                </button>
                <button
                  type="button"
                  @click="desactivarEgreso(eg.id)"
                  class="w-8 h-8 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs text-red-500"
                  title="Eliminar"
                >
                  🗑️
                </button>
              </div>
            </div>
          </template>
        </div>
      </template>
    </div>
  </div>
</template>
