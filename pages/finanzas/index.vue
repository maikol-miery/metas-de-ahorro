<script setup lang="ts">
import { ref, watch } from 'vue'
import { usarTiendaAhorro } from '~/stores/usarTiendaAhorro'
import {
  usarTiendaFinanzas,
  type CuentaFinanzaInfo,
  type CobroProgramadoInfo,
  type PagoEgresoProgramadoInfo,
  type MovimientoFinanzaInfo
} from '~/stores/usarTiendaFinanzas'
import ModalCuentaFinanza from '~/components/finanzas/ModalCuentaFinanza.vue'
import ModalCategoriasFinanza from '~/components/finanzas/ModalCategoriasFinanza.vue'
import ModalMovimientoFinanza from '~/components/finanzas/ModalMovimientoFinanza.vue'
import ModalFijosFinanza from '~/components/finanzas/ModalFijosFinanza.vue'
import ModalTelegramFinanza from '~/components/finanzas/ModalTelegramFinanza.vue'
import TabCategoriasFinanza from '~/components/finanzas/TabCategoriasFinanza.vue'
import TabComprasFinanza from '~/components/finanzas/TabComprasFinanza.vue'

const tiendaUsuario = usarTiendaAhorro()
const tiendaFinanzas = usarTiendaFinanzas()

const tabActiva = ref<'cuentas' | 'categorias' | 'compras' | 'historial'>('cuentas')

// Modales
const mostrarModalCuenta = ref(false)
const cuentaEditando = ref<CuentaFinanzaInfo | null>(null)
const mostrarModalCategorias = ref(false)
const mostrarModalMovimiento = ref(false)
const movimientoEditando = ref<MovimientoFinanzaInfo | null>(null)
const tipoMovimientoModal = ref<'ingreso' | 'gasto' | 'transferencia'>('gasto')
const mostrarModalFijos = ref(false)
const mostrarModalTelegram = ref(false)
const mostrarModalTasaManual = ref(false)
const valorTasaManual = ref<number | null>(null)
const guardandoTasa = ref(false)
const comprobanteLightbox = ref<string | null>(null)
const confirmandoId = ref<string | null>(null)
const cargandoPlantilla = ref(false)

// Filtros del historial
const filtroCuentaId = ref<number | ''>('')
const filtroCategoriaId = ref<number | ''>('')
const filtroTipo = ref<string>('')
const filtroOrigen = ref<string>('')

async function cargarTodo() {
  await Promise.all([
    tiendaFinanzas.cargarResumen(),
    tiendaFinanzas.cargarCompras(),
    aplicarFiltrosHistorial()
  ])
}

async function aplicarFiltrosHistorial() {
  await tiendaFinanzas.cargarMovimientos({
    cuentaId: filtroCuentaId.value,
    categoriaId: filtroCategoriaId.value,
    tipo: filtroTipo.value,
    origen: filtroOrigen.value
  })
}

watch(
  () => tiendaUsuario.usuario?.id,
  async (usuarioId) => {
    if (usuarioId) {
      await cargarTodo()
    } else {
      tiendaFinanzas.limpiarEstado()
    }
  },
  { immediate: true }
)

watch([filtroCuentaId, filtroCategoriaId, filtroTipo, filtroOrigen], () => {
  if (tiendaUsuario.usuario?.id) {
    aplicarFiltrosHistorial()
  }
})

function abrirNuevaCuenta() {
  cuentaEditando.value = null
  mostrarModalCuenta.value = true
}

function abrirEditarCuenta(cta: CuentaFinanzaInfo) {
  cuentaEditando.value = cta
  mostrarModalCuenta.value = true
}

async function eliminarCuenta(cta: CuentaFinanzaInfo) {
  if (!confirm(`¿Archivar o eliminar la cuenta "${cta.nombre}"?`)) return
  try {
    await tiendaFinanzas.eliminarOArchivarCuenta(cta.id)
  } catch (err: any) {
    alert(err.data?.statusMessage || 'Error al archivar la cuenta')
  }
}

async function cargarCuentasSugeridas() {
  cargandoPlantilla.value = true
  try {
    await tiendaFinanzas.cargarCuentasSugeridas()
  } catch (err: any) {
    alert(err.data?.statusMessage || 'Error al cargar cuentas sugeridas')
  } finally {
    cargandoPlantilla.value = false
  }
}

function abrirMovimiento(tipo: 'ingreso' | 'gasto' | 'transferencia') {
  movimientoEditando.value = null
  tipoMovimientoModal.value = tipo
  mostrarModalMovimiento.value = true
}

function abrirEditarMovimiento(mov: MovimientoFinanzaInfo) {
  movimientoEditando.value = mov
  tipoMovimientoModal.value = mov.tipo
  mostrarModalMovimiento.value = true
}

function abrirModalTasa() {
  valorTasaManual.value = tiendaFinanzas.tasa?.valorBsPorUsd || null
  mostrarModalTasaManual.value = true
}

async function guardarTasaManual() {
  if (!valorTasaManual.value || valorTasaManual.value <= 0) return
  guardandoTasa.value = true
  try {
    await tiendaFinanzas.actualizarTasaManual(Number(valorTasaManual.value))
    mostrarModalTasaManual.value = false
  } catch (err: any) {
    alert(err.data?.statusMessage || 'No se pudo actualizar la tasa')
  } finally {
    guardandoTasa.value = false
  }
}

async function confirmarIngresoProgramado(cobro: CobroProgramadoInfo) {
  confirmandoId.value = `cobro-${cobro.id}`
  try {
    await tiendaFinanzas.confirmarCobro(cobro.id)
    tiendaUsuario.lanzarConfeti(false)
  } catch (err: any) {
    alert(err.data?.statusMessage || 'Error al confirmar el cobro')
  } finally {
    confirmandoId.value = null
  }
}

async function confirmarEgresoProgramado(pago: PagoEgresoProgramadoInfo) {
  confirmandoId.value = `pago-${pago.id}`
  try {
    await tiendaFinanzas.confirmarPagoEgreso(pago.id)
  } catch (err: any) {
    alert(err.data?.statusMessage || 'Error al confirmar el egreso')
  } finally {
    confirmandoId.value = null
  }
}

async function borrarMovimiento(movId: number, descripcion: string) {
  if (!confirm(`¿Eliminar "${descripcion}"?\nSe revertirá automáticamente el saldo en tu cuenta.`)) return
  try {
    await tiendaFinanzas.eliminarMovimiento(movId)
    await aplicarFiltrosHistorial()
  } catch (err: any) {
    alert(err.data?.statusMessage || 'No se pudo eliminar el movimiento')
  }
}

function formatearMoneda(valor: number, moneda: string) {
  const num = Number(valor || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })
  if (moneda === 'VES') return `Bs. ${num}`
  if (moneda === 'USDT') return `${num} USDT`
  return `$${num}`
}

function formatearFechaHora(fechaIso: string) {
  const d = new Date(fechaIso)
  return (
    d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }) +
    ' · ' +
    d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  )
}
</script>

<template>
  <div class="space-y-6">
    <!-- Si no está autenticado -->
    <div v-if="!tiendaUsuario.usuario" class="tarjeta-duo p-8 text-center max-w-md mx-auto my-8 space-y-4">
      <div class="text-5xl">💰</div>
      <h1 class="text-2xl font-black text-gray-900 dark:text-white">
        Finanzas Personales Bimoneda
      </h1>
      <p class="text-xs font-bold text-gray-500 dark:text-duo-oscuro-muted">
        Inicia sesión para gestionar tus billeteras en Bs. y USD a tasa oficial BCV y conectar tu bot de Telegram.
      </p>
      <div class="space-y-2.5 pt-2">
        <NuxtLink
          to="/login"
          class="block w-full py-3.5 boton-duo-verde text-center text-sm border-b-4 active:border-b-0 active:translate-y-1"
        >
          INICIAR SESIÓN
        </NuxtLink>
        <NuxtLink
          to="/registro"
          class="block w-full py-3 boton-duo-blanco text-center text-xs border-b-4 active:border-b-0 active:translate-y-1"
        >
          CREAR CUENTA GRATIS
        </NuxtLink>
      </div>
    </div>

    <!-- Dashboard de Finanzas Personales -->
    <div v-else class="space-y-6">
      <!-- 1. HEADER: TASA BCV + BALANCE CONSOLIDADO HOY -->
      <section class="tarjeta-duo p-5 sm:p-6 bg-gradient-to-br from-white to-matcha-crema/40 dark:from-duo-oscuro-tarjeta dark:to-duo-oscuro-fondo">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <span class="text-[11px] font-black uppercase tracking-wider text-gray-400">
              Balance Total Consolidado Hoy
            </span>
            <div class="flex items-baseline gap-2.5 flex-wrap mt-0.5">
              <h1 class="text-3xl sm:text-4xl font-black text-matcha-verde">
                {{ formatearMoneda(tiendaFinanzas.balanceTotalUsdHoy, 'USD') }}
                <span class="text-xs font-bold text-gray-400">USD</span>
              </h1>
              <span class="text-sm sm:text-base font-extrabold text-gray-500 dark:text-duo-oscuro-muted">
                ≈ {{ formatearMoneda(tiendaFinanzas.balanceTotalVesHoy, 'VES') }}
              </span>
            </div>
          </div>

          <!-- Badge de Tasa Oficial BCV -->
          <div class="flex items-center gap-2 self-start sm:self-auto flex-wrap">
            <div class="px-3.5 py-2 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border-2 border-duo-azul-sombra border-b-4 flex items-center gap-2.5">
              <div>
                <span class="text-[10px] font-black uppercase tracking-wider text-duo-azul block leading-tight">
                  Tasa {{ tiendaFinanzas.tasa?.fuente || 'BCV' }}
                </span>
                <span class="text-sm sm:text-base font-black text-gray-900 dark:text-white">
                  Bs. {{ tiendaFinanzas.tasa ? tiendaFinanzas.tasa.valorBsPorUsd.toFixed(2) : '--' }}
                </span>
              </div>

              <div class="flex items-center gap-1 pl-2 border-l border-blue-200 dark:border-blue-800">
                <button
                  type="button"
                  @click="tiendaFinanzas.refrescarTasaBcv()"
                  :disabled="tiendaFinanzas.refrescandoTasa"
                  class="w-8 h-8 rounded-xl bg-white dark:bg-duo-oscuro-tarjeta border border-blue-200 dark:border-blue-800 flex items-center justify-center text-xs hover:scale-105 transition-transform"
                  title="Refrescar tasa oficial BCV"
                >
                  <span :class="{ 'animate-spin inline-block': tiendaFinanzas.refrescandoTasa }">🔄</span>
                </button>
                <button
                  type="button"
                  @click="abrirModalTasa"
                  class="w-8 h-8 rounded-xl bg-white dark:bg-duo-oscuro-tarjeta border border-blue-200 dark:border-blue-800 flex items-center justify-center text-xs hover:scale-105 transition-transform"
                  title="Ajuste manual de tasa"
                >
                  ✏️
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Estadísticas del Mes (sin transferencias) -->
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mt-5 pt-4 border-t border-duo-claro-borde dark:border-duo-oscuro-borde">
          <div class="p-3 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border-2 border-matcha-verde/40">
            <span class="text-[10px] font-black uppercase tracking-wider text-matcha-verde block">
              📥 Ingresos del Mes
            </span>
            <div class="text-lg sm:text-xl font-black text-matcha-verde mt-0.5">
              +${{ tiendaFinanzas.estadisticasMes.ingresosUsd.toFixed(2) }}
            </div>
            <span class="text-[10px] font-bold text-gray-400">
              Bs. {{ tiendaFinanzas.estadisticasMes.ingresosVes.toFixed(2) }}
            </span>
          </div>

          <div class="p-3 rounded-2xl bg-red-50/60 dark:bg-red-950/20 border-2 border-red-300 dark:border-red-900">
            <span class="text-[10px] font-black uppercase tracking-wider text-duo-rojo block">
              📤 Gastos del Mes
            </span>
            <div class="text-lg sm:text-xl font-black text-duo-rojo mt-0.5">
              -${{ tiendaFinanzas.estadisticasMes.gastosUsd.toFixed(2) }}
            </div>
            <span class="text-[10px] font-bold text-gray-400">
              Bs. {{ tiendaFinanzas.estadisticasMes.gastosVes.toFixed(2) }}
            </span>
          </div>

          <div class="col-span-2 sm:col-span-1 p-3 rounded-2xl bg-gray-50 dark:bg-duo-oscuro-fondo border-2 border-duo-claro-borde dark:border-duo-oscuro-borde">
            <span class="text-[10px] font-black uppercase tracking-wider text-gray-400 block">
              📊 Flujo Neto del Mes
            </span>
            <div
              :class="[
                'text-lg sm:text-xl font-black mt-0.5',
                tiendaFinanzas.estadisticasMes.netoUsd >= 0 ? 'text-matcha-verde' : 'text-duo-rojo'
              ]"
            >
              {{ tiendaFinanzas.estadisticasMes.netoUsd >= 0 ? '+' : '' }}${{ tiendaFinanzas.estadisticasMes.netoUsd.toFixed(2) }}
            </div>
            <span class="text-[10px] font-bold text-gray-400">
              Excluye transferencias internas
            </span>
          </div>
        </div>
      </section>

      <!-- NAVEGACIÓN INTERNA EN 4 PESTAÑAS 3D -->
      <div class="grid grid-cols-4 gap-1.5 sm:gap-2">
        <button
          type="button"
          @click="tabActiva = 'cuentas'"
          :class="[
            'py-2.5 px-1.5 sm:px-3 rounded-2xl border-2 font-black text-[11px] sm:text-xs flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 border-b-4 active:border-b-0 active:translate-y-1 transition-all',
            tabActiva === 'cuentas' ? 'boton-duo-verde' : 'boton-duo-blanco'
          ]"
        >
          <span class="text-sm">💳</span>
          <span>Cuentas</span>
        </button>

        <button
          type="button"
          @click="tabActiva = 'categorias'"
          :class="[
            'py-2.5 px-1.5 sm:px-3 rounded-2xl border-2 font-black text-[11px] sm:text-xs flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 border-b-4 active:border-b-0 active:translate-y-1 transition-all',
            tabActiva === 'categorias' ? 'boton-duo-amarillo' : 'boton-duo-blanco'
          ]"
        >
          <span class="text-sm">📊</span>
          <span>Categorías</span>
        </button>

        <button
          type="button"
          @click="tabActiva = 'compras'"
          :class="[
            'relative py-2.5 px-1.5 sm:px-3 rounded-2xl border-2 font-black text-[11px] sm:text-xs flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 border-b-4 active:border-b-0 active:translate-y-1 transition-all',
            tabActiva === 'compras' ? 'boton-duo-azul' : 'boton-duo-blanco'
          ]"
        >
          <span class="text-sm">🛒</span>
          <span>Compras</span>
          <span
            v-if="tiendaFinanzas.comprasResumen.cantidadPendientes > 0"
            class="px-1.5 py-0.2 rounded-full bg-duo-amarillo text-gray-900 text-[9px] font-black absolute -top-1.5 -right-1 sm:static"
          >
            {{ tiendaFinanzas.comprasResumen.cantidadPendientes }}
          </span>
        </button>

        <button
          type="button"
          @click="tabActiva = 'historial'"
          :class="[
            'py-2.5 px-1.5 sm:px-3 rounded-2xl border-2 font-black text-[11px] sm:text-xs flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 border-b-4 active:border-b-0 active:translate-y-1 transition-all',
            tabActiva === 'historial' ? 'boton-duo-verde' : 'boton-duo-blanco'
          ]"
        >
          <span class="text-sm">📜</span>
          <span>Historial</span>
        </button>
      </div>

      <!-- ========================================== -->
      <!-- TAB 1: CUENTAS, PENDIENTES Y ACCIONES      -->
      <!-- ========================================== -->
      <div v-if="tabActiva === 'cuentas'" class="space-y-6">
        <!-- 2. ACCIONES RÁPIDAS 3D ESTILO DUOLINGO -->
        <section class="grid grid-cols-3 sm:grid-cols-6 gap-2">
        <button
          type="button"
          @click="abrirMovimiento('ingreso')"
          class="py-3 px-2 rounded-2xl bg-matcha-verde text-white font-black text-xs border-2 border-matcha-verde-sombra border-b-4 active:border-b-0 active:translate-y-1 flex flex-col items-center justify-center gap-1 transition-all"
        >
          <span class="text-lg leading-none">📥</span>
          <span>+ Ingreso</span>
        </button>

        <button
          type="button"
          @click="abrirMovimiento('gasto')"
          class="py-3 px-2 rounded-2xl bg-duo-rojo text-white font-black text-xs border-2 border-duo-rojo-sombra border-b-4 active:border-b-0 active:translate-y-1 flex flex-col items-center justify-center gap-1 transition-all"
        >
          <span class="text-lg leading-none">📤</span>
          <span>- Gasto</span>
        </button>

        <button
          type="button"
          @click="abrirMovimiento('transferencia')"
          class="py-3 px-2 rounded-2xl bg-duo-azul text-white font-black text-xs border-2 border-duo-azul-sombra border-b-4 active:border-b-0 active:translate-y-1 flex flex-col items-center justify-center gap-1 transition-all"
        >
          <span class="text-lg leading-none">⇄</span>
          <span>Transferir</span>
        </button>

        <button
          type="button"
          @click="mostrarModalCategorias = true"
          class="py-3 px-2 rounded-2xl bg-white dark:bg-duo-oscuro-tarjeta text-gray-800 dark:text-white font-black text-xs border-2 border-duo-claro-borde dark:border-duo-oscuro-borde border-b-4 active:border-b-0 active:translate-y-1 flex flex-col items-center justify-center gap-1 transition-all"
        >
          <span class="text-lg leading-none">🏷️</span>
          <span>Categorías</span>
        </button>

        <button
          type="button"
          @click="mostrarModalFijos = true"
          class="py-3 px-2 rounded-2xl bg-duo-amarillo text-gray-900 font-black text-xs border-2 border-duo-amarillo-sombra border-b-4 active:border-b-0 active:translate-y-1 flex flex-col items-center justify-center gap-1 transition-all"
        >
          <span class="text-lg leading-none">📅</span>
          <span>Fijos</span>
        </button>

        <button
          type="button"
          @click="mostrarModalTelegram = true"
          class="relative py-3 px-2 rounded-2xl bg-white dark:bg-duo-oscuro-tarjeta text-gray-800 dark:text-white font-black text-xs border-2 border-duo-azul-sombra border-b-4 active:border-b-0 active:translate-y-1 flex flex-col items-center justify-center gap-1 transition-all"
        >
          <span
            v-if="tiendaFinanzas.telegram.vinculado"
            class="w-2.5 h-2.5 rounded-full bg-matcha-verde absolute top-2 right-2"
            title="Telegram conectado"
          ></span>
          <span class="text-lg leading-none">🤖</span>
          <span class="truncate max-w-full">Telegram</span>
        </button>
      </section>

      <!-- 3. MIS CUENTAS / BILLETERAS -->
      <section class="space-y-3">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-lg sm:text-xl font-black text-gray-900 dark:text-white flex items-center gap-2">
            <span>💳</span> Mis Cuentas y Billeteras
          </h2>
          <button
            type="button"
            @click="abrirNuevaCuenta"
            class="boton-duo-verde px-3.5 py-2 text-xs border-b-4 active:border-b-0 active:translate-y-1 flex items-center gap-1"
          >
            <span>+</span>
            <span>Nueva Cuenta</span>
          </button>
        </div>

        <!-- Estado vacío con plantilla sugerida opcional -->
        <div
          v-if="tiendaFinanzas.cuentas.length === 0"
          class="tarjeta-duo p-7 text-center space-y-4"
        >
          <div class="w-16 h-16 mx-auto rounded-3xl bg-matcha-crema dark:bg-duo-oscuro-fondo border-2 border-duo-claro-borde dark:border-duo-oscuro-borde border-b-4 flex items-center justify-center text-3xl">
            🏦
          </div>
          <div>
            <h3 class="text-lg font-black text-gray-900 dark:text-white">
              Aún no tienes cuentas registradas
            </h3>
            <p class="text-xs font-bold text-gray-400 mt-1 max-w-md mx-auto">
              Crea tus propias cuentas bancarias, billeteras digitales o efectivo en Bs., USD o USDT, o parte desde nuestra plantilla sugerida.
            </p>
          </div>
          <div class="flex flex-col sm:flex-row items-center justify-center gap-2.5">
            <button
              type="button"
              @click="cargarCuentasSugeridas"
              :disabled="cargandoPlantilla"
              class="boton-duo-amarillo px-4 py-3 text-xs border-b-4 active:border-b-0 active:translate-y-1 w-full sm:w-auto"
            >
              ⚡ Cargar cuentas sugeridas (BDV, Provincial, Binance, Efectivo)
            </button>
            <button
              type="button"
              @click="abrirNuevaCuenta"
              class="boton-duo-verde px-4 py-3 text-xs border-b-4 active:border-b-0 active:translate-y-1 w-full sm:w-auto"
            >
              + Crear Cuenta Manual
            </button>
          </div>
        </div>

        <!-- Grid de Billeteras en 2 columnas -->
        <div v-else class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          <div
            v-for="cta in tiendaFinanzas.cuentas"
            :key="cta.id"
            class="tarjeta-duo p-3 sm:p-4 flex flex-col justify-between gap-2.5 min-w-0"
          >
            <div class="flex items-start justify-between gap-1.5">
              <div class="flex items-center gap-2 min-w-0">
                <div
                  class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl border-2 border-b-4 flex items-center justify-center text-base sm:text-lg text-white flex-shrink-0"
                  :style="{ backgroundColor: cta.color || '#90AD2E', borderColor: 'rgba(0,0,0,0.2)' }"
                >
                  {{ cta.icono }}
                </div>
                <div class="min-w-0">
                  <div class="flex items-center gap-1">
                    <h3 class="text-xs sm:text-sm font-black text-gray-900 dark:text-white truncate">
                      {{ cta.nombre }}
                    </h3>
                    <span
                      v-if="cta.esPrincipal"
                      class="text-duo-naranja text-[10px] font-black flex-shrink-0"
                      title="Cuenta principal"
                    >
                      ★
                    </span>
                  </div>
                  <p v-if="cta.proposito" class="text-[10px] font-bold text-gray-400 truncate">
                    {{ cta.proposito }}
                  </p>
                </div>
              </div>
            </div>

            <div class="pt-2 border-t border-duo-claro-borde/60 dark:border-duo-oscuro-borde flex items-end justify-between gap-1">
              <div class="min-w-0">
                <span class="text-sm sm:text-lg font-black text-gray-900 dark:text-white block leading-tight truncate">
                  {{ formatearMoneda(cta.saldoActual, cta.moneda) }}
                </span>
                <span class="text-[10px] sm:text-[11px] font-extrabold text-matcha-verde block truncate">
                  {{
                    cta.moneda === 'VES'
                      ? `≈ ${formatearMoneda(cta.equivalenteUsdHoy, 'USD')}`
                      : `≈ ${formatearMoneda(cta.equivalenteVesHoy, 'VES')}`
                  }}
                </span>
              </div>

              <div class="flex items-center gap-1 flex-shrink-0">
                <button
                  type="button"
                  @click="abrirEditarCuenta(cta)"
                  class="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-gray-100 dark:bg-duo-oscuro-fondo border border-duo-claro-borde dark:border-duo-oscuro-borde text-[10px] hover:border-duo-azul"
                  title="Editar cuenta"
                >
                  ✏️
                </button>
                <button
                  type="button"
                  @click="eliminarCuenta(cta)"
                  class="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-[10px] text-red-500"
                  title="Archivar o eliminar"
                >
                  🗑️
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Acceso rápido a compras pendientes cuando hay pendientes -->
      <section
        v-if="tiendaFinanzas.comprasResumen.cantidadPendientes > 0"
        class="tarjeta-duo p-3.5 sm:p-4 bg-blue-50/40 dark:bg-blue-950/20 border-duo-azul-sombra/50 flex items-center justify-between gap-3"
      >
        <div class="min-w-0">
          <span class="text-xs font-black text-duo-azul block">
            🛒 Tienes {{ tiendaFinanzas.comprasResumen.cantidadPendientes }} cosas por comprar pendientes
          </span>
          <span class="text-[11px] font-bold text-gray-500 dark:text-duo-oscuro-muted">
            Total estimado: ${{ tiendaFinanzas.comprasResumen.totalEstimadoUsd.toFixed(2) }} USD (≈ Bs. {{ tiendaFinanzas.comprasResumen.totalEstimadoVes.toFixed(2) }})
          </span>
        </div>
        <button
          type="button"
          @click="tabActiva = 'compras'"
          class="boton-duo-azul px-3 py-2 text-xs flex-shrink-0 border-b-4 active:border-b-0 active:translate-y-1"
        >
          Ver lista →
        </button>
      </section>

      <!-- 4. BANDEJA DE PENDIENTES (INGRESOS Y EGRESOS FIJOS) -->
      <section v-if="tiendaFinanzas.totalPendientes > 0" class="space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="text-lg sm:text-xl font-black text-gray-900 dark:text-white flex items-center gap-2">
            <span>🔔</span> Bandeja de Pendientes
            <span class="text-xs px-2 py-0.5 rounded-full bg-duo-amarillo text-gray-900">
              {{ tiendaFinanzas.totalPendientes }}
            </span>
          </h2>
          <button
            type="button"
            @click="mostrarModalFijos = true"
            class="text-xs font-black text-duo-azul hover:underline"
          >
            Gestionar fijos →
          </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <!-- Cobros de ingresos fijos pendientes / atrasados -->
          <div
            v-for="cobro in tiendaFinanzas.cobrosPendientes"
            :key="`c-${cobro.id}`"
            :class="[
              'tarjeta-duo p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3',
              cobro.estado === 'atrasado'
                ? 'border-red-400 dark:border-red-700 bg-red-50/40 dark:bg-red-950/20'
                : 'border-matcha-verde/50'
            ]"
          >
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-matcha-verde">
                  📥 Ingreso Fijo
                </span>
                <span
                  v-if="cobro.estado === 'atrasado'"
                  class="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-red-500 text-white animate-pulse"
                >
                  ⚠️ Atrasado
                </span>
              </div>
              <h4 class="text-sm font-black text-gray-900 dark:text-white mt-1 truncate">
                {{ cobro.ingresoFijo?.titulo }}
              </h4>
              <p class="text-xs font-bold text-gray-500 dark:text-duo-oscuro-muted">
                {{ formatearMoneda(cobro.ingresoFijo?.montoEsperado || 0, cobro.ingresoFijo?.moneda || 'USD') }} ·
                Esperado: {{ cobro.fechaEsperada }} · {{ cobro.ingresoFijo?.cuenta?.nombre }}
              </p>
            </div>

            <button
              type="button"
              @click="confirmarIngresoProgramado(cobro)"
              :disabled="confirmandoId === `cobro-${cobro.id}`"
              class="boton-duo-verde px-3.5 py-2.5 text-xs flex-shrink-0 border-b-4 active:border-b-0 active:translate-y-1"
            >
              {{ confirmandoId === `cobro-${cobro.id}` ? 'Confirmando...' : '¡Ya lo recibí! ✅' }}
            </button>
          </div>

          <!-- Pagos de egresos fijos pendientes -->
          <div
            v-for="pago in tiendaFinanzas.pagosPendientes"
            :key="`p-${pago.id}`"
            class="tarjeta-duo p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-duo-amarillo-sombra/60"
          >
            <div class="min-w-0">
              <span class="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-duo-naranja">
                📤 Egreso Fijo
              </span>
              <h4 class="text-sm font-black text-gray-900 dark:text-white mt-1 truncate">
                {{ pago.egresoFijo?.titulo }}
              </h4>
              <p class="text-xs font-bold text-gray-500 dark:text-duo-oscuro-muted">
                {{ formatearMoneda(pago.egresoFijo?.montoEstimado || 0, pago.egresoFijo?.moneda || 'VES') }} ·
                Fecha: {{ pago.fechaEsperada }} · {{ pago.egresoFijo?.cuenta?.nombre }}
              </p>
            </div>

            <button
              type="button"
              @click="confirmarEgresoProgramado(pago)"
              :disabled="confirmandoId === `pago-${pago.id}`"
              class="boton-duo-amarillo px-3.5 py-2.5 text-xs flex-shrink-0 border-b-4 active:border-b-0 active:translate-y-1"
            >
              {{ confirmandoId === `pago-${pago.id}` ? 'Aplicando...' : 'Marcar descontado ✅' }}
            </button>
          </div>
        </div>
      </section>
      </div>

      <!-- ========================================== -->
      <!-- TAB 2: ANÁLISIS Y GESTIÓN DE CATEGORÍAS    -->
      <!-- ========================================== -->
      <TabCategoriasFinanza
        v-else-if="tabActiva === 'categorias'"
        @abrirGestionCategorias="mostrarModalCategorias = true"
      />

      <!-- ========================================== -->
      <!-- TAB 3: LISTA DE COMPRAS PENDIENTES         -->
      <!-- ========================================== -->
      <TabComprasFinanza
        v-else-if="tabActiva === 'compras'"
      />

      <!-- ========================================== -->
      <!-- TAB 4: HISTORIAL AUDITABLE CON FILTROS     -->
      <!-- ========================================== -->
      <section v-else-if="tabActiva === 'historial'" class="space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h2 class="text-lg sm:text-xl font-black text-gray-900 dark:text-white flex items-center gap-2">
            <span>📜</span> Historial Auditable
          </h2>
          <span class="text-xs font-bold text-gray-400">
            Montos y tasa BCV congelados al día de cada operación
          </span>
        </div>

        <!-- Barra de Filtros -->
        <div class="tarjeta-duo p-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
          <select
            v-model="filtroTipo"
            class="px-2.5 py-2 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-bold text-xs text-gray-900 dark:text-white"
          >
            <option value="">Todos los tipos</option>
            <option value="ingreso">📥 Ingresos</option>
            <option value="gasto">📤 Gastos</option>
            <option value="transferencia">⇄ Transferencias</option>
          </select>

          <select
            v-model="filtroCuentaId"
            class="px-2.5 py-2 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-bold text-xs text-gray-900 dark:text-white"
          >
            <option value="">Todas las cuentas</option>
            <option v-for="c in tiendaFinanzas.cuentas" :key="c.id" :value="c.id">
              {{ c.icono }} {{ c.nombre }}
            </option>
          </select>

          <select
            v-model="filtroCategoriaId"
            class="px-2.5 py-2 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-bold text-xs text-gray-900 dark:text-white"
          >
            <option value="">Todas las categorías</option>
            <option v-for="cat in tiendaFinanzas.categorias" :key="cat.id" :value="cat.id">
              {{ cat.icono }} {{ cat.nombre }}
            </option>
          </select>

          <select
            v-model="filtroOrigen"
            class="px-2.5 py-2 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-bold text-xs text-gray-900 dark:text-white"
          >
            <option value="">Web y Telegram</option>
            <option value="web">🌐 Solo Web</option>
            <option value="telegram">🤖 Solo Telegram</option>
          </select>
        </div>

        <!-- Estado vacío del historial -->
        <div
          v-if="tiendaFinanzas.movimientos.length === 0"
          class="tarjeta-duo p-8 text-center space-y-2"
        >
          <div class="text-4xl">🧾</div>
          <p class="font-black text-gray-700 dark:text-gray-200">
            No hay movimientos registrados con estos filtros
          </p>
          <p class="text-xs font-bold text-gray-400">
            Registra un ingreso, gasto o transferencia arriba, o envía un capture a tu bot de Telegram.
          </p>
        </div>

        <!-- Lista de movimientos -->
        <div v-else class="space-y-2.5">
          <div
            v-for="mov in tiendaFinanzas.movimientos"
            :key="mov.id"
            class="tarjeta-duo p-3.5 sm:p-4 flex items-center justify-between gap-3"
          >
            <div class="flex items-start gap-3 min-w-0 flex-1">
              <!-- Ícono -->
              <div
                class="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl border-2 border-b-4 flex items-center justify-center text-lg text-white flex-shrink-0"
                :style="{
                  backgroundColor:
                    mov.tipo === 'transferencia'
                      ? '#3B82F6'
                      : mov.categoria?.color || (mov.tipo === 'ingreso' ? '#90AD2E' : '#E11D48'),
                  borderColor: 'rgba(0,0,0,0.2)'
                }"
              >
                {{
                  mov.tipo === 'transferencia'
                    ? '⇄'
                    : mov.categoria?.icono || (mov.tipo === 'ingreso' ? '📥' : '📤')
                }}
              </div>

              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="text-sm font-black text-gray-900 dark:text-white break-words">
                    {{ mov.descripcion }}
                  </span>
                  <span
                    v-if="mov.origen === 'telegram'"
                    class="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-duo-azul text-[10px] font-black"
                  >
                    🤖 Telegram
                  </span>
                  <span
                    v-if="mov.categoria"
                    class="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-duo-oscuro-fondo text-gray-600 dark:text-duo-oscuro-muted text-[10px] font-black"
                  >
                    {{ mov.categoria.icono }} {{ mov.categoria.nombre }}
                  </span>
                </div>

                <div class="text-[11px] font-bold text-gray-500 dark:text-duo-oscuro-muted mt-0.5 flex items-center gap-1.5 flex-wrap">
                  <span v-if="mov.tipo === 'transferencia'">
                    {{ mov.cuenta?.icono }} {{ mov.cuenta?.nombre }} → {{ mov.cuentaDestino?.icono }} {{ mov.cuentaDestino?.nombre }}
                  </span>
                  <span v-else-if="mov.cuenta">
                    {{ mov.cuenta.icono }} {{ mov.cuenta.nombre }}
                  </span>
                  <span v-if="mov.referencia" class="font-mono text-duo-azul">
                    · Ref: {{ mov.referencia }}
                  </span>
                  <button
                    v-if="mov.comprobanteUrl"
                    type="button"
                    @click="comprobanteLightbox = mov.comprobanteUrl"
                    class="text-duo-azul underline font-black"
                  >
                    · 📸 Ver capture
                  </button>
                </div>

                <div class="text-[10px] font-extrabold text-gray-400 mt-0.5">
                  {{ formatearFechaHora(mov.fechaMovimiento) }} · Tasa BCV día: Bs. {{ Number(mov.tasaBcv).toFixed(2) }}
                </div>
              </div>
            </div>

            <!-- Montos congelados y eliminar -->
            <div class="text-right flex-shrink-0 flex flex-col items-end gap-1">
              <div>
                <div
                  :class="[
                    'font-black text-sm sm:text-base',
                    mov.tipo === 'ingreso'
                      ? 'text-matcha-verde'
                      : mov.tipo === 'gasto'
                        ? 'text-duo-rojo'
                        : 'text-duo-azul'
                  ]"
                >
                  {{ mov.tipo === 'ingreso' ? '+' : mov.tipo === 'gasto' ? '-' : '⇄ ' }}{{ formatearMoneda(mov.montoUsd, 'USD') }}
                </div>
                <div class="text-[11px] font-bold text-gray-400">
                  Bs. {{ Number(mov.montoVes).toFixed(2) }}
                </div>
              </div>
              <div class="flex items-center gap-1">
                <button
                  type="button"
                  @click="abrirEditarMovimiento(mov)"
                  class="px-2 py-0.5 rounded-lg bg-gray-100 dark:bg-duo-oscuro-fondo border border-duo-claro-borde dark:border-duo-oscuro-borde text-[10px] font-black text-gray-700 dark:text-gray-200 hover:border-duo-azul transition-colors"
                  title="Editar movimiento y ajustar saldo"
                >
                  ✏️
                </button>
                <button
                  type="button"
                  @click="borrarMovimiento(mov.id, mov.descripcion)"
                  class="px-2 py-0.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-[10px] font-black text-red-500 hover:bg-red-100 transition-colors"
                  title="Eliminar movimiento y revertir saldo"
                >
                  🗑️
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- MODALES -->
    <ModalCuentaFinanza
      v-if="mostrarModalCuenta"
      :cuentaEditar="cuentaEditando"
      @cerrar="mostrarModalCuenta = false"
      @guardada="mostrarModalCuenta = false"
    />

    <ModalCategoriasFinanza
      v-if="mostrarModalCategorias"
      @cerrar="mostrarModalCategorias = false"
    />

    <ModalMovimientoFinanza
      v-if="mostrarModalMovimiento"
      :tipoInicial="tipoMovimientoModal"
      :movimientoEditar="movimientoEditando"
      @cerrar="mostrarModalMovimiento = false; movimientoEditando = null"
      @registrado="mostrarModalMovimiento = false; movimientoEditando = null"
    />

    <ModalFijosFinanza
      v-if="mostrarModalFijos"
      @cerrar="mostrarModalFijos = false"
    />

    <ModalTelegramFinanza
      v-if="mostrarModalTelegram"
      @cerrar="mostrarModalTelegram = false"
    />

    <!-- Modal ajuste manual de tasa BCV -->
    <div
      v-if="mostrarModalTasaManual"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
    >
      <div class="relative w-full max-w-xs tarjeta-duo p-5 space-y-4">
        <button
          type="button"
          @click="mostrarModalTasaManual = false"
          class="absolute top-3.5 right-3.5 text-gray-400 font-black"
        >
          ✕
        </button>
        <div>
          <h3 class="text-lg font-black text-gray-900 dark:text-white">
            ✏️ Ajustar Tasa BCV
          </h3>
          <p class="text-xs font-bold text-gray-400 mt-0.5">
            Define manualmente cuántos Bolívares equivale 1 USD.
          </p>
        </div>
        <form @submit.prevent="guardarTasaManual" class="space-y-3">
          <input
            v-model.number="valorTasaManual"
            type="number"
            step="0.0001"
            min="0.01"
            required
            placeholder="Ej. 52.45"
            class="w-full px-3.5 py-2.5 rounded-2xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-black text-lg text-gray-900 dark:text-white"
          />
          <div class="flex items-center gap-2">
            <button
              type="button"
              @click="mostrarModalTasaManual = false"
              class="boton-duo-blanco flex-1 py-2.5 text-xs border-b-4 active:border-b-0 active:translate-y-1"
            >
              Cancelar
            </button>
            <button
              type="submit"
              :disabled="guardandoTasa"
              class="boton-duo-azul flex-1 py-2.5 text-xs border-b-4 active:border-b-0 active:translate-y-1"
            >
              {{ guardandoTasa ? 'Guardando...' : 'Guardar' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Lightbox de capture -->
    <div
      v-if="comprobanteLightbox"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
      @click="comprobanteLightbox = null"
    >
      <div class="relative max-w-lg max-h-[90vh]">
        <button
          type="button"
          @click="comprobanteLightbox = null"
          class="absolute -top-10 right-0 text-white font-black text-lg"
        >
          ✕ Cerrar
        </button>
        <img
          :src="comprobanteLightbox"
          alt="Comprobante de Telegram"
          class="rounded-2xl max-h-[85vh] w-auto mx-auto shadow-2xl object-contain border-2 border-white/20"
        />
      </div>
    </div>
  </div>
</template>
