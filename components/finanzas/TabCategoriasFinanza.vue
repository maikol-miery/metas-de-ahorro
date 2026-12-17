<script setup lang="ts">
import { ref, computed } from 'vue'
import { usarTiendaFinanzas } from '~/stores/usarTiendaFinanzas'

const emit = defineEmits<{
  (e: 'abrirGestionCategorias'): void
}>()

const tiendaFinanzas = usarTiendaFinanzas()
const tipoVista = ref<'gasto' | 'ingreso'>('gasto')

const desgloseFiltrado = computed(() =>
  tiendaFinanzas.desgloseCategorias.filter((d) => d.tipo === tipoVista.value)
)

const totalMesTipoUsd = computed(() =>
  tipoVista.value === 'gasto'
    ? tiendaFinanzas.estadisticasMes.gastosUsd
    : tiendaFinanzas.estadisticasMes.ingresosUsd
)

const categoriasDelTipo = computed(() =>
  tiendaFinanzas.categorias.filter((c) => c.tipo === tipoVista.value)
)
</script>

<template>
  <div class="space-y-5">
    <!-- Cabecera y selector Gastos vs Ingresos -->
    <div class="tarjeta-duo p-4 sm:p-5 space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 class="text-lg sm:text-xl font-black text-gray-900 dark:text-white flex items-center gap-2">
            <span>📊</span> Análisis por Categoría (Este Mes)
          </h2>
          <p class="text-xs font-bold text-gray-400">
            Visualiza cuánto has {{ tipoVista === 'gasto' ? 'gastado' : 'ingresado' }} en cada categoría.
          </p>
        </div>

        <button
          type="button"
          @click="emit('abrirGestionCategorias')"
          class="boton-duo-azul px-3.5 py-2 text-xs border-b-4 active:border-b-0 active:translate-y-1 self-start sm:self-auto"
        >
          🏷️ Gestionar Categorías
        </button>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <button
          type="button"
          @click="tipoVista = 'gasto'"
          :class="[
            'py-2.5 rounded-2xl border-2 text-xs font-black border-b-4 active:border-b-0 active:translate-y-1 transition-all',
            tipoVista === 'gasto'
              ? 'bg-duo-rojo text-white border-duo-rojo-sombra'
              : 'boton-duo-blanco'
          ]"
        >
          📤 Gastos (${{ tiendaFinanzas.estadisticasMes.gastosUsd.toFixed(2) }})
        </button>
        <button
          type="button"
          @click="tipoVista = 'ingreso'"
          :class="[
            'py-2.5 rounded-2xl border-2 text-xs font-black border-b-4 active:border-b-0 active:translate-y-1 transition-all',
            tipoVista === 'ingreso'
              ? 'boton-duo-verde'
              : 'boton-duo-blanco'
          ]"
        >
          📥 Ingresos (${{ tiendaFinanzas.estadisticasMes.ingresosUsd.toFixed(2) }})
        </button>
      </div>

      <!-- Gráfico de Distribución Visual (Barras apiladas + Detalle) -->
      <div v-if="desgloseFiltrado.length > 0 && totalMesTipoUsd > 0" class="space-y-3 pt-2">
        <div class="h-5 w-full rounded-full overflow-hidden flex bg-gray-100 dark:bg-duo-oscuro-fondo border-2 border-duo-claro-borde dark:border-duo-oscuro-borde">
          <div
            v-for="item in desgloseFiltrado"
            :key="`${item.tipo}-${item.categoriaId ?? 'sin'}`"
            class="h-full transition-all duration-500"
            :style="{
              width: `${Math.max(item.porcentaje, 3)}%`,
              backgroundColor: item.color
            }"
            :title="`${item.nombre}: $${item.totalUsd.toFixed(2)} (${item.porcentaje}%)`"
          ></div>
        </div>

        <!-- Cards de categorías en 2 columnas -->
        <div class="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
          <div
            v-for="item in desgloseFiltrado"
            :key="`card-${item.tipo}-${item.categoriaId ?? 'sin'}`"
            class="p-3 rounded-2xl bg-gray-50 dark:bg-duo-oscuro-fondo border-2 border-duo-claro-borde dark:border-duo-oscuro-borde flex flex-col justify-between gap-2"
          >
            <div class="flex items-center justify-between gap-1.5">
              <div class="flex items-center gap-1.5 min-w-0">
                <span
                  class="w-7 h-7 rounded-xl flex items-center justify-center text-sm text-white flex-shrink-0"
                  :style="{ backgroundColor: item.color }"
                >
                  {{ item.icono }}
                </span>
                <span class="text-xs font-black text-gray-900 dark:text-white truncate">
                  {{ item.nombre }}
                </span>
              </div>
              <span class="text-[11px] font-black px-1.5 py-0.5 rounded-full bg-white dark:bg-duo-oscuro-tarjeta text-gray-600 dark:text-gray-300 flex-shrink-0">
                {{ item.porcentaje }}%
              </span>
            </div>

            <div>
              <div
                :class="[
                  'text-base sm:text-lg font-black leading-tight',
                  tipoVista === 'gasto' ? 'text-duo-rojo' : 'text-matcha-verde'
                ]"
              >
                ${{ item.totalUsd.toFixed(2) }}
              </div>
              <div class="text-[10px] font-bold text-gray-400">
                Bs. {{ item.totalVes.toFixed(2) }} · {{ item.cantidad }} {{ item.cantidad === 1 ? 'mov.' : 'movs.' }}
              </div>
            </div>

            <div class="barra-jugosa h-2">
              <div
                class="barra-jugosa-relleno"
                :style="{ width: `${item.porcentaje}%`, backgroundColor: item.color }"
              ></div>
            </div>
          </div>
        </div>
      </div>

      <!-- Sin movimientos en el mes -->
      <div v-else class="p-6 text-center rounded-2xl bg-gray-50 dark:bg-duo-oscuro-fondo border-2 border-dashed border-duo-claro-borde dark:border-duo-oscuro-borde">
        <div class="text-3xl mb-1">📊</div>
        <p class="text-xs font-black text-gray-600 dark:text-gray-300">
          Aún no hay {{ tipoVista === 'gasto' ? 'gastos' : 'ingresos' }} registrados este mes
        </p>
        <p class="text-[11px] font-bold text-gray-400 mt-0.5">
          Cuando registres movimientos, aquí verás el gráfico y el total por cada categoría.
        </p>
      </div>
    </div>

    <!-- Lista rápida de Mis Categorías Configuradas (en 2 columnas) -->
    <div class="tarjeta-duo p-4 sm:p-5 space-y-3">
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-sm sm:text-base font-black text-gray-900 dark:text-white">
          🏷️ Tus Categorías de {{ tipoVista === 'gasto' ? 'Gasto' : 'Ingreso' }} ({{ categoriasDelTipo.length }})
        </h3>
        <button
          type="button"
          @click="emit('abrirGestionCategorias')"
          class="text-xs font-black text-duo-azul hover:underline"
        >
          + Editar / Agregar
        </button>
      </div>

      <div v-if="categoriasDelTipo.length === 0" class="text-center py-4 space-y-2">
        <p class="text-xs font-bold text-gray-400">No has creado categorías todavía.</p>
        <button
          type="button"
          @click="emit('abrirGestionCategorias')"
          class="boton-duo-amarillo px-3.5 py-2 text-xs border-b-4 active:border-b-0 active:translate-y-1"
        >
          ⚡ Crear o cargar sugeridas
        </button>
      </div>

      <div v-else class="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <div
          v-for="cat in categoriasDelTipo"
          :key="cat.id"
          class="p-2.5 rounded-2xl bg-gray-50 dark:bg-duo-oscuro-fondo border-2 border-duo-claro-borde dark:border-duo-oscuro-borde flex items-center gap-2 min-w-0"
        >
          <span
            class="w-8 h-8 rounded-xl flex items-center justify-center text-sm text-white flex-shrink-0"
            :style="{ backgroundColor: cat.color }"
          >
            {{ cat.icono }}
          </span>
          <span class="text-xs font-black text-gray-800 dark:text-white truncate">
            {{ cat.nombre }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
