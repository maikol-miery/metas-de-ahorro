<script setup lang="ts">
import { ref, computed } from 'vue'
import { usarTiendaFinanzas, type CategoriaFinanzaInfo } from '~/stores/usarTiendaFinanzas'

const emit = defineEmits<{
  (e: 'cerrar'): void
}>()

const tiendaFinanzas = usarTiendaFinanzas()

const tabTipo = ref<'gasto' | 'ingreso'>('gasto')
const editando = ref<CategoriaFinanzaInfo | null>(null)
const nombre = ref('')
const icono = ref('🍔')
const color = ref('#D97706')
const procesando = ref(false)
const error = ref<string | null>(null)

const iconosPorTipo = computed(() =>
  tabTipo.value === 'ingreso'
    ? ['💼', '🚀', '🎬', '✨', '💵', '🎁', '📈', '🛠️']
    : ['🍔', '🚌', '🏍️', '🏦', '🛒', '🎉', '💊', '🏠', '📱', '⚡']
)

const colores = ['#90AD2E', '#3B82F6', '#D97706', '#E11D48', '#9333EA', '#EC4899', '#16A34A', '#64748B']

const listaFiltrada = computed(() =>
  tiendaFinanzas.categorias.filter((c) => c.tipo === tabTipo.value)
)

function iniciarEdicion(cat: CategoriaFinanzaInfo) {
  editando.value = cat
  nombre.value = cat.nombre
  icono.value = cat.icono
  color.value = cat.color
  tabTipo.value = cat.tipo
}

function cancelarEdicion() {
  editando.value = null
  nombre.value = ''
  icono.value = tabTipo.value === 'ingreso' ? '💼' : '🍔'
}

async function guardarCategoria() {
  error.value = null
  if (!nombre.value.trim()) {
    error.value = 'Escribe un nombre para la categoría'
    return
  }

  procesando.value = true
  try {
    if (editando.value) {
      await tiendaFinanzas.editarCategoria(editando.value.id, {
        nombre: nombre.value.trim(),
        icono: icono.value,
        color: color.value,
        tipo: tabTipo.value
      })
    } else {
      await tiendaFinanzas.crearCategoria({
        nombre: nombre.value.trim(),
        icono: icono.value,
        color: color.value,
        tipo: tabTipo.value
      })
    }
    cancelarEdicion()
  } catch (err: any) {
    error.value = err.data?.statusMessage || err.message || 'Error al guardar categoría'
  } finally {
    procesando.value = false
  }
}

async function borrarCategoria(cat: CategoriaFinanzaInfo) {
  if (!confirm(`¿Eliminar o archivar la categoría "${cat.nombre}"?`)) return
  try {
    await tiendaFinanzas.eliminarCategoria(cat.id)
    if (editando.value?.id === cat.id) cancelarEdicion()
  } catch (err: any) {
    error.value = err.data?.statusMessage || 'Error al eliminar categoría'
  }
}

async function cargarPlantilla() {
  procesando.value = true
  error.value = null
  try {
    await tiendaFinanzas.cargarCategoriasSugeridas()
  } catch (err: any) {
    error.value = err.data?.statusMessage || 'No se pudieron cargar las sugeridas'
  } finally {
    procesando.value = false
  }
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
        <span class="text-3xl">🏷️</span>
        <h2 class="text-xl font-black text-gray-900 dark:text-white mt-1">
          Mis Categorías
        </h2>
        <p class="text-xs font-bold text-gray-400">
          Estas categorías también aparecerán automáticamente como botones en tu bot de Telegram.
        </p>
      </div>

      <!-- Botón opcional plantilla sugerida -->
      <div class="mb-4 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border-2 border-duo-amarillo-sombra flex items-center justify-between gap-2">
        <div class="text-xs">
          <span class="font-black text-amber-900 dark:text-amber-300 block">⚡ Plantilla rápida</span>
          <span class="font-bold text-amber-700 dark:text-amber-400 text-[11px]">
            Quincena, Emprendimiento, Comida, Transporte, Moto...
          </span>
        </div>
        <button
          type="button"
          @click="cargarPlantilla"
          :disabled="procesando"
          class="boton-duo-amarillo px-3 py-1.5 text-xs flex-shrink-0 border-b-4 active:border-b-0 active:translate-y-1"
        >
          Cargar sugeridas
        </button>
      </div>

      <!-- Selector Ingresos vs Gastos -->
      <div class="grid grid-cols-2 gap-2 mb-4">
        <button
          type="button"
          @click="tabTipo = 'gasto'; cancelarEdicion()"
          :class="[
            'py-2.5 rounded-2xl border-2 font-black text-xs border-b-4 active:border-b-0 active:translate-y-1 transition-all',
            tabTipo === 'gasto'
              ? 'bg-duo-rojo text-white border-duo-rojo-sombra'
              : 'boton-duo-blanco'
          ]"
        >
          📤 Gastos ({{ tiendaFinanzas.categoriasGasto.length }})
        </button>
        <button
          type="button"
          @click="tabTipo = 'ingreso'; cancelarEdicion()"
          :class="[
            'py-2.5 rounded-2xl border-2 font-black text-xs border-b-4 active:border-b-0 active:translate-y-1 transition-all',
            tabTipo === 'ingreso'
              ? 'boton-duo-verde'
              : 'boton-duo-blanco'
          ]"
        >
          📥 Ingresos ({{ tiendaFinanzas.categoriasIngreso.length }})
        </button>
      </div>

      <div
        v-if="error"
        class="mb-3 p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 text-red-500 text-xs font-bold"
      >
        ⚠️ {{ error }}
      </div>

      <!-- Formulario crear / editar -->
      <form
        @submit.prevent="guardarCategoria"
        class="p-3.5 rounded-2xl bg-gray-50 dark:bg-duo-oscuro-fondo border-2 border-duo-claro-borde dark:border-duo-oscuro-borde space-y-3 mb-4"
      >
        <div class="flex items-center gap-2">
          <input
            v-model="icono"
            type="text"
            maxlength="8"
            class="w-11 h-10 text-center text-lg rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-white dark:bg-duo-oscuro-tarjeta"
          />
          <input
            v-model="nombre"
            type="text"
            required
            :placeholder="tabTipo === 'ingreso' ? 'Ej. Quincena, Streaming...' : 'Ej. Comida, Gasolina...'"
            class="flex-1 h-10 px-3 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-white dark:bg-duo-oscuro-tarjeta font-bold text-xs text-gray-900 dark:text-white focus:outline-none focus:border-duo-verde"
          />
          <button
            type="submit"
            :disabled="procesando"
            class="boton-duo-verde px-3.5 h-10 text-xs border-b-4 active:border-b-0 active:translate-y-1"
          >
            {{ editando ? 'Guardar' : '+ Crear' }}
          </button>
        </div>

        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-1 flex-wrap">
            <button
              v-for="ic in iconosPorTipo"
              :key="ic"
              type="button"
              @click="icono = ic"
              class="w-7 h-7 rounded-lg bg-white dark:bg-duo-oscuro-tarjeta border border-duo-claro-borde dark:border-duo-oscuro-borde text-sm hover:scale-110 transition-transform"
            >
              {{ ic }}
            </button>
          </div>
          <div class="flex items-center gap-1">
            <button
              v-for="c in colores"
              :key="c"
              type="button"
              @click="color = c"
              :class="['w-5 h-5 rounded-full border', color === c ? 'ring-2 ring-black dark:ring-white' : 'opacity-75']"
              :style="{ backgroundColor: c }"
            ></button>
          </div>
        </div>

        <button
          v-if="editando"
          type="button"
          @click="cancelarEdicion"
          class="text-[11px] font-black text-gray-400 hover:text-gray-700 underline"
        >
          Cancelar edición
        </button>
      </form>

      <!-- Lista de categorías -->
      <div class="space-y-2 max-h-60 overflow-y-auto pr-1">
        <div
          v-if="listaFiltrada.length === 0"
          class="text-center py-6 text-xs font-bold text-gray-400"
        >
          No tienes categorías de {{ tabTipo }} aún. Crea una arriba o carga las sugeridas.
        </div>

        <div
          v-for="cat in listaFiltrada"
          :key="cat.id"
          class="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-white dark:bg-duo-oscuro-fondo border-2 border-duo-claro-borde dark:border-duo-oscuro-borde"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <span
              class="w-9 h-9 rounded-xl flex items-center justify-center text-base text-white flex-shrink-0 border-b-2"
              :style="{ backgroundColor: cat.color, borderColor: 'rgba(0,0,0,0.2)' }"
            >
              {{ cat.icono }}
            </span>
            <span class="text-sm font-black text-gray-900 dark:text-white truncate">
              {{ cat.nombre }}
            </span>
          </div>

          <div class="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              @click="iniciarEdicion(cat)"
              class="w-8 h-8 rounded-xl bg-gray-100 dark:bg-duo-oscuro-tarjeta border border-duo-claro-borde dark:border-duo-oscuro-borde text-xs hover:border-duo-azul"
              title="Editar"
            >
              ✏️
            </button>
            <button
              type="button"
              @click="borrarCategoria(cat)"
              class="w-8 h-8 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs text-red-500"
              title="Eliminar"
            >
              🗑️
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
