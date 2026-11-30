<script setup lang="ts">
import { computed, ref } from 'vue'
import { usarTiendaAhorro, type SubMetaInfo } from '~/stores/usarTiendaAhorro'

const props = defineProps<{
  submetas: SubMetaInfo[]
  totalAhorrado: number
  metaId?: number
  puedeEditar?: boolean
}>()

const tienda = usarTiendaAhorro()

const modalSubMetaAbierto = ref(false)
const submetaEditando = ref<SubMetaInfo | null>(null)
const formIcono = ref('🎯')
const formTitulo = ref('')
const formMonto = ref<number | null>(null)
const errorSubMeta = ref<string | null>(null)
const guardandoSubMeta = ref(false)

const submetaParaEliminar = ref<SubMetaInfo | null>(null)
const eliminandoSubMeta = ref(false)

function abrirCrearSubMeta() {
  submetaEditando.value = null
  formIcono.value = '⭐'
  formTitulo.value = ''
  formMonto.value = null
  errorSubMeta.value = null
  modalSubMetaAbierto.value = true
}

function abrirEditarSubMeta(sm: SubMetaInfo) {
  submetaEditando.value = sm
  formIcono.value = sm.icono || '🎯'
  formTitulo.value = sm.titulo
  formMonto.value = sm.montoObjetivo
  errorSubMeta.value = null
  modalSubMetaAbierto.value = true
}

async function guardarSubMeta() {
  if (!props.metaId) return
  errorSubMeta.value = null

  if (!formTitulo.value.trim()) {
    errorSubMeta.value = 'Ingresa un nombre para el hito'
    return
  }
  if (!formMonto.value || formMonto.value <= 0) {
    errorSubMeta.value = 'El monto debe ser mayor a $0'
    return
  }

  guardandoSubMeta.value = true
  try {
    if (submetaEditando.value) {
      await tienda.editarSubMeta(props.metaId, submetaEditando.value.id, {
        titulo: formTitulo.value.trim(),
        montoObjetivo: Number(formMonto.value),
        icono: formIcono.value.trim() || '🎯'
      })
    } else {
      await tienda.crearSubMeta(props.metaId, {
        titulo: formTitulo.value.trim(),
        montoObjetivo: Number(formMonto.value),
        icono: formIcono.value.trim() || '🎯'
      })
    }
    modalSubMetaAbierto.value = false
  } catch (err: any) {
    errorSubMeta.value = err.data?.statusMessage || err.message || 'Error al guardar el hito'
  } finally {
    guardandoSubMeta.value = false
  }
}

async function confirmarEliminarSubMeta() {
  if (!props.metaId || !submetaParaEliminar.value) return
  eliminandoSubMeta.value = true
  try {
    await tienda.eliminarSubMeta(props.metaId, submetaParaEliminar.value.id)
    submetaParaEliminar.value = null
  } catch (err: any) {
    alert(err.data?.statusMessage || 'Error al eliminar el hito')
  } finally {
    eliminandoSubMeta.value = false
  }
}

interface EstadoSubMeta {
  submeta: SubMetaInfo
  montoAsignado: number
  porcentaje: number
  estado: 'completada' | 'en_progreso' | 'bloqueada'
}

const submetasCalculadas = computed<EstadoSubMeta[]>(() => {
  let acumuladorRestante = props.totalAhorrado
  const resultado: EstadoSubMeta[] = []

  const listaOrdenada = [...props.submetas].sort((a, b) => a.orden - b.orden)

  for (let i = 0; i < listaOrdenada.length; i++) {
    const sm = listaOrdenada[i]
    const montoMeta = sm.montoObjetivo
    const montoAsignado = Math.min(acumuladorRestante, montoMeta)
    acumuladorRestante = Math.max(0, acumuladorRestante - montoAsignado)

    const porcentaje = montoMeta > 0 ? Math.min(100, Math.round((montoAsignado / montoMeta) * 100)) : 0

    let estado: 'completada' | 'en_progreso' | 'bloqueada'

    if (porcentaje >= 100) {
      estado = 'completada'
    } else if (montoAsignado > 0 || i === 0 || (resultado[i - 1] && resultado[i - 1].estado === 'completada')) {
      estado = 'en_progreso'
    } else {
      estado = 'bloqueada'
    }

    resultado.push({
      submeta: sm,
      montoAsignado,
      porcentaje,
      estado
    })
  }

  return resultado
})
</script>

<template>
  <div class="py-4 sm:py-6 px-1 sm:px-4">
    <div class="text-center mb-6 sm:mb-8">
      <h3 class="text-xl sm:text-2xl font-black text-gray-900 dark:text-white">
        El Camino de Hitos 🗺️
      </h3>
      <p class="text-xs sm:text-sm font-bold text-gray-500 dark:text-duo-oscuro-muted mt-1">
        Cada dólar que ahorras desbloquea tus metas paso a paso como en Duolingo.
      </p>

      <button
        v-if="puedeEditar && metaId"
        type="button"
        @click="abrirCrearSubMeta"
        class="mt-4 boton-duo-verde px-4 py-2.5 text-xs inline-flex items-center gap-1.5"
      >
        <span>+</span>
        <span>Añadir Hito / Sub-meta</span>
      </button>
    </div>

    <div v-if="submetasCalculadas.length === 0" class="tarjeta-duo p-8 text-center max-w-md mx-auto">
      <div class="text-4xl mb-2">🗺️</div>
      <p class="font-black text-gray-700 dark:text-gray-200">No hay hitos configurados todavía</p>
      <p class="text-xs font-bold text-gray-400 mt-1">Agrega sub-metas para dividir tu objetivo en etapas.</p>
    </div>

    <!-- Contenedor del camino vertical -->
    <div v-else class="relative max-w-md mx-auto">
      <!-- Línea conectora de fondo -->
      <div class="absolute left-7 sm:left-10 top-8 bottom-8 w-1.5 bg-gray-200 dark:bg-duo-oscuro-borde rounded-full"></div>

      <div class="space-y-6 sm:space-y-8 relative">
        <div
          v-for="(item, indice) in submetasCalculadas"
          :key="item.submeta.id"
          class="flex items-start gap-3 sm:gap-6 group"
        >
          <!-- Nodo circular del camino con efecto 3D -->
          <div class="relative z-10 flex-shrink-0">
            <!-- Halo animado si está en progreso -->
            <div
              v-if="item.estado === 'en_progreso'"
              class="absolute -inset-2 rounded-full bg-duo-amarillo/30 dark:bg-duo-amarillo/20 animate-ping opacity-75"
            ></div>

            <div
              :class="[
                'w-14 h-14 sm:w-20 sm:h-20 rounded-2xl sm:rounded-3xl border-2 flex flex-col items-center justify-center text-xl sm:text-3xl shadow-md transition-all duration-300 select-none',
                item.estado === 'completada'
                  ? 'bg-duo-verde border-duo-verde-sombra border-b-[6px] text-white'
                  : item.estado === 'en_progreso'
                  ? 'bg-duo-amarillo border-duo-amarillo-sombra border-b-[6px] text-gray-900 scale-105'
                  : 'bg-gray-100 dark:bg-duo-oscuro-tarjeta border-gray-300 dark:border-duo-oscuro-borde border-b-[6px] text-gray-400 dark:text-gray-600 grayscale'
              ]"
            >
              <span>{{ item.submeta.icono || '🎯' }}</span>
              <span
                v-if="item.estado === 'completada'"
                class="text-[10px] font-black uppercase tracking-wider text-white"
              >
                ¡Listo!
              </span>
              <span
                v-else-if="item.estado === 'en_progreso'"
                class="text-[10px] font-black uppercase tracking-wider text-amber-950"
              >
                {{ item.porcentaje }}%
              </span>
              <span
                v-else
                class="text-xs"
              >
                🔒
              </span>
            </div>
          </div>

          <!-- Tarjeta de información de la etapa 3D -->
          <div
            :class="[
              'flex-1 min-w-0 p-3.5 sm:p-4 rounded-2xl border-2 transition-all',
              item.estado === 'completada'
                ? 'bg-emerald-50 dark:bg-emerald-950/20 border-duo-verde/40 border-b-4'
                : item.estado === 'en_progreso'
                ? 'bg-amber-50 dark:bg-amber-950/20 border-duo-amarillo-sombra border-b-4 shadow-sm'
                : 'bg-white dark:bg-duo-oscuro-tarjeta border-duo-claro-borde dark:border-duo-oscuro-borde border-b-4 opacity-75'
            ]"
          >
            <div class="flex items-center justify-between gap-2 mb-1 flex-wrap">
              <span class="text-xs font-black uppercase tracking-wider text-gray-400 dark:text-gray-500">
                Hito {{ indice + 1 }}
              </span>
              <div class="flex items-center gap-1.5">
                <span
                  :class="[
                    'text-[10px] sm:text-xs font-black px-2 py-0.5 rounded-full',
                    item.estado === 'completada'
                      ? 'bg-duo-verde text-white'
                      : item.estado === 'en_progreso'
                      ? 'bg-duo-amarillo text-gray-900'
                      : 'bg-gray-200 dark:bg-gray-700 text-gray-500'
                  ]"
                >
                  {{ item.estado === 'completada' ? '¡Desbloqueado!' : item.estado === 'en_progreso' ? 'En Progreso' : 'Bloqueado' }}
                </span>

                <template v-if="puedeEditar && metaId">
                  <button
                    type="button"
                    @click="abrirEditarSubMeta(item.submeta)"
                    class="w-7 h-7 rounded-lg bg-gray-100 dark:bg-duo-oscuro-fondo border border-gray-200 dark:border-gray-700 flex items-center justify-center text-xs hover:border-duo-azul"
                    title="Editar hito"
                  >
                    ✏️
                  </button>
                  <button
                    type="button"
                    @click="submetaParaEliminar = item.submeta"
                    class="w-7 h-7 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 flex items-center justify-center text-xs text-red-500 hover:bg-red-100"
                    title="Eliminar hito"
                  >
                    🗑️
                  </button>
                </template>
              </div>
            </div>

            <h4 class="text-base sm:text-lg font-black text-gray-900 dark:text-white break-words">
              {{ item.submeta.titulo }}
            </h4>

            <div class="flex items-baseline justify-between gap-2 mt-1 text-xs sm:text-sm font-extrabold text-gray-700 dark:text-gray-300">
              <span>Ahorrado: ${{ item.montoAsignado }}</span>
              <span class="text-gray-400 dark:text-gray-500 font-bold">Meta: ${{ item.submeta.montoObjetivo }}</span>
            </div>

            <!-- Barra jugosa de progreso -->
            <div class="barra-jugosa h-4 mt-2">
              <div
                class="barra-jugosa-relleno"
                :class="item.estado === 'completada' ? 'bg-duo-verde' : 'bg-duo-amarillo'"
                :style="{ width: `${item.porcentaje}%` }"
              ></div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- MODAL CREAR / EDITAR SUB-META -->
    <div
      v-if="modalSubMetaAbierto"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
    >
      <div class="relative w-full max-w-sm tarjeta-duo p-5 sm:p-6">
        <button
          type="button"
          @click="modalSubMetaAbierto = false"
          class="absolute top-4 right-4 text-gray-400 hover:text-gray-900 dark:hover:text-white font-black"
        >
          ✕
        </button>

        <h3 class="text-lg font-black text-gray-900 dark:text-white mb-1">
          {{ submetaEditando ? '✏️ Editar Hito' : '🗺️ Nuevo Hito / Sub-meta' }}
        </h3>
        <p class="text-xs font-bold text-gray-400 mb-4">
          Define el nombre, emoji y monto objetivo de esta etapa.
        </p>

        <div v-if="errorSubMeta" class="mb-3 p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 text-red-500 text-xs font-bold">
          ⚠️ {{ errorSubMeta }}
        </div>

        <form @submit.prevent="guardarSubMeta" class="space-y-3">
          <div class="flex items-center gap-2">
            <div class="w-16">
              <label class="block text-[10px] font-black uppercase text-gray-500 mb-1">Emoji</label>
              <input
                v-model="formIcono"
                type="text"
                maxlength="8"
                class="w-full h-11 text-center text-xl rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo"
              />
            </div>
            <div class="flex-1">
              <label class="block text-[10px] font-black uppercase text-gray-500 mb-1">Título del Hito *</label>
              <input
                v-model="formTitulo"
                type="text"
                required
                placeholder="Ej. Cascos Certificados"
                class="w-full h-11 px-3 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-bold text-xs text-gray-900 dark:text-white focus:outline-none focus:border-duo-verde"
              />
            </div>
          </div>

          <div>
            <label class="block text-[10px] font-black uppercase text-gray-500 mb-1">Monto del Hito ($ USD) *</label>
            <div class="relative">
              <span class="absolute left-3.5 top-2.5 font-black text-gray-400">$</span>
              <input
                v-model.number="formMonto"
                type="number"
                step="any"
                min="0.01"
                required
                placeholder="150"
                class="w-full pl-8 pr-3 py-2.5 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-black text-gray-900 dark:text-white focus:outline-none focus:border-duo-verde"
              />
            </div>
          </div>

          <div class="flex items-center gap-2 pt-2">
            <button
              type="button"
              @click="modalSubMetaAbierto = false"
              class="boton-duo-blanco flex-1 py-2.5 text-xs"
            >
              Cancelar
            </button>
            <button
              type="submit"
              :disabled="guardandoSubMeta"
              class="boton-duo-verde flex-1 py-2.5 text-xs flex items-center justify-center gap-1"
            >
              <span v-if="guardandoSubMeta" class="animate-spin">⏳</span>
              <span>{{ submetaEditando ? 'Guardar' : 'Añadir' }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- MODAL CONFIRMAR ELIMINAR SUB-META -->
    <div
      v-if="submetaParaEliminar"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
    >
      <div class="relative w-full max-w-sm tarjeta-duo p-5 sm:p-6 text-center space-y-4">
        <div class="w-14 h-14 mx-auto rounded-2xl bg-red-100 dark:bg-red-950/40 border-2 border-red-400 border-b-4 flex items-center justify-center text-2xl">
          🗑️
        </div>
        <div>
          <h3 class="text-lg font-black text-gray-900 dark:text-white">
            ¿Eliminar hito "{{ submetaParaEliminar.titulo }}"?
          </h3>
          <p class="text-xs font-bold text-gray-400 mt-1">
            Se recalculará automáticamente el monto objetivo total de la meta y los cuadritos pendientes (sin tocar lo que ya ahorraste).
          </p>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            @click="submetaParaEliminar = null"
            class="boton-duo-blanco flex-1 py-2.5 text-xs"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="confirmarEliminarSubMeta"
            :disabled="eliminandoSubMeta"
            class="p-2.5 rounded-2xl bg-red-500 hover:bg-red-600 border-2 border-red-700 border-b-4 text-white font-black flex-1 text-xs"
          >
            {{ eliminandoSubMeta ? 'Eliminando...' : 'Sí, eliminar' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
