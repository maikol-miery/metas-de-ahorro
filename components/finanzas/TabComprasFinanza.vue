<script setup lang="ts">
import { ref, computed } from 'vue'
import { usarTiendaFinanzas, type CompraPendienteInfo } from '~/stores/usarTiendaFinanzas'
import { usarTiendaAhorro } from '~/stores/usarTiendaAhorro'

const tiendaFinanzas = usarTiendaFinanzas()
const tiendaUsuario = usarTiendaAhorro()

const titulo = ref('')
const precioEstimado = ref<number | null>(null)
const moneda = ref<'USD' | 'VES'>('USD')
const prioridad = ref<'alta' | 'media' | 'baja'>('media')
const categoriaId = ref<number | ''>('')
const nota = ref('')
const guardando = ref(false)
const error = ref<string | null>(null)

// Edición
const editando = ref<CompraPendienteInfo | null>(null)

// Modal "Ya lo compré"
const itemParaComprar = ref<CompraPendienteInfo | null>(null)
const descontarDeCuenta = ref(true)
const cuentaIdCompra = ref<number | ''>('')
const montoPagadoCompra = ref<number | null>(null)
const monedaPagadaCompra = ref<'USD' | 'VES' | 'USDT'>('USD')
const procesandoCompra = ref(false)

const pendientes = computed(() =>
  tiendaFinanzas.compras.filter((c) => c.estado === 'pendiente')
)
const comprados = computed(() =>
  tiendaFinanzas.compras.filter((c) => c.estado === 'comprado')
)

function iniciarEdicion(item: CompraPendienteInfo) {
  editando.value = item
  titulo.value = item.titulo
  precioEstimado.value = item.precioEstimado
  moneda.value = item.moneda
  prioridad.value = item.prioridad
  categoriaId.value = item.categoriaId || ''
  nota.value = item.nota || ''
}

function cancelarEdicion() {
  editando.value = null
  titulo.value = ''
  precioEstimado.value = null
  moneda.value = 'USD'
  prioridad.value = 'media'
  categoriaId.value = ''
  nota.value = ''
}

async function guardarItem() {
  error.value = null
  if (!titulo.value.trim()) {
    error.value = 'Escribe qué necesitas comprar'
    return
  }

  guardando.value = true
  try {
    const payload = {
      titulo: titulo.value.trim(),
      precioEstimado: precioEstimado.value && precioEstimado.value > 0 ? Number(precioEstimado.value) : null,
      moneda: moneda.value,
      prioridad: prioridad.value,
      categoriaId: categoriaId.value ? Number(categoriaId.value) : null,
      nota: nota.value.trim() || null
    }

    if (editando.value) {
      await tiendaFinanzas.editarCompra(editando.value.id, payload)
    } else {
      await tiendaFinanzas.crearCompra(payload)
    }
    cancelarEdicion()
  } catch (err: any) {
    error.value = err.data?.statusMessage || err.message || 'Error al guardar artículo'
  } finally {
    guardando.value = false
  }
}

function abrirModalComprar(item: CompraPendienteInfo) {
  itemParaComprar.value = item
  descontarDeCuenta.value = tiendaFinanzas.cuentas.length > 0 && !!item.precioEstimado
  cuentaIdCompra.value = tiendaFinanzas.cuentas[0]?.id || ''
  montoPagadoCompra.value = item.precioEstimado
  monedaPagadaCompra.value = item.moneda || 'USD'
}

async function confirmarCompra() {
  if (!itemParaComprar.value) return
  procesandoCompra.value = true
  try {
    await tiendaFinanzas.marcarCompraRealizada(itemParaComprar.value.id, {
      registrarGasto: descontarDeCuenta.value,
      cuentaId: descontarDeCuenta.value && cuentaIdCompra.value ? Number(cuentaIdCompra.value) : undefined,
      montoPagado: descontarDeCuenta.value && montoPagadoCompra.value ? Number(montoPagadoCompra.value) : undefined,
      monedaPagada: monedaPagadaCompra.value
    })
    tiendaUsuario.lanzarConfeti(false)
    itemParaComprar.value = null
  } catch (err: any) {
    alert(err.data?.statusMessage || 'Error al marcar como comprado')
  } finally {
    procesandoCompra.value = false
  }
}

async function reactivarItem(item: CompraPendienteInfo) {
  await tiendaFinanzas.editarCompra(item.id, { estado: 'pendiente' })
}

async function borrarItem(item: CompraPendienteInfo) {
  if (!confirm(`¿Eliminar "${item.titulo}" de la lista?`)) return
  await tiendaFinanzas.eliminarCompra(item.id)
}
</script>

<template>
  <div class="space-y-5">
    <!-- Tarjeta Resumen de Lista de Compras -->
    <div class="tarjeta-duo p-4 sm:p-5 bg-gradient-to-br from-white to-amber-50/40 dark:from-duo-oscuro-tarjeta dark:to-duo-oscuro-fondo">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 class="text-lg sm:text-xl font-black text-gray-900 dark:text-white flex items-center gap-2">
            <span>🛒</span> Lista de Compras Pendientes
          </h2>
          <p class="text-xs font-bold text-gray-400">
            Anota lo que necesitas comprar para tenerlo claro cuando cobres. El precio es opcional.
          </p>
        </div>
        <div class="px-3.5 py-2 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border-2 border-duo-amarillo-sombra self-start sm:self-auto">
          <span class="text-[10px] font-black uppercase text-duo-naranja block">
            Presupuesto pendiente ({{ pendientes.length }})
          </span>
          <span class="text-base font-black text-gray-900 dark:text-white">
            ${{ tiendaFinanzas.totalPendienteUsd.toFixed(2) }} USD
          </span>
          <span class="text-[11px] font-bold text-gray-500 ml-1">
            (≈ Bs. {{ tiendaFinanzas.totalPendienteVes.toFixed(2) }})
          </span>
        </div>
      </div>

      <!-- Formulario Rápido Agregar / Editar -->
      <form
        @submit.prevent="guardarItem"
        class="mt-4 p-3.5 rounded-2xl bg-gray-50 dark:bg-duo-oscuro-fondo border-2 border-duo-claro-borde dark:border-duo-oscuro-borde space-y-2.5"
      >
        <div v-if="error" class="p-2 rounded-xl bg-red-50 text-red-500 text-xs font-bold">
          ⚠️ {{ error }}
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            v-model="titulo"
            type="text"
            required
            placeholder="¿Qué necesitas comprar? (Ej. Casco, aceite moto...)"
            class="sm:col-span-2 px-3 py-2.5 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-white dark:bg-duo-oscuro-tarjeta font-bold text-xs text-gray-900 dark:text-white focus:outline-none focus:border-duo-verde"
          />

          <div class="flex gap-1.5">
            <input
              v-model.number="precioEstimado"
              type="number"
              step="0.01"
              min="0.01"
              placeholder="Precio (opcional)"
              class="flex-1 min-w-0 px-3 py-2.5 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-white dark:bg-duo-oscuro-tarjeta font-black text-xs text-gray-900 dark:text-white"
            />
            <select
              v-model="moneda"
              class="px-2 py-2.5 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-white dark:bg-duo-oscuro-tarjeta font-black text-xs text-gray-900 dark:text-white"
            >
              <option value="USD">$</option>
              <option value="VES">Bs</option>
            </select>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <select
            v-model="prioridad"
            class="px-2.5 py-2 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-white dark:bg-duo-oscuro-tarjeta font-bold text-xs text-gray-900 dark:text-white"
          >
            <option value="alta">🔴 Prioridad Alta</option>
            <option value="media">🟡 Prioridad Media</option>
            <option value="baja">🟢 Prioridad Baja</option>
          </select>

          <select
            v-model="categoriaId"
            class="px-2.5 py-2 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-white dark:bg-duo-oscuro-tarjeta font-bold text-xs text-gray-900 dark:text-white"
          >
            <option value="">🏷️ Sin categoría</option>
            <option v-for="cat in tiendaFinanzas.categoriasGasto" :key="cat.id" :value="cat.id">
              {{ cat.icono }} {{ cat.nombre }}
            </option>
          </select>

          <input
            v-model="nota"
            type="text"
            placeholder="Nota (opcional)"
            class="col-span-2 sm:col-span-1 px-2.5 py-2 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-white dark:bg-duo-oscuro-tarjeta font-bold text-xs text-gray-900 dark:text-white"
          />

          <div class="col-span-2 sm:col-span-1 flex gap-1.5">
            <button
              v-if="editando"
              type="button"
              @click="cancelarEdicion"
              class="boton-duo-blanco px-3 py-2 text-xs border-b-4 active:border-b-0 active:translate-y-1"
            >
              Cancelar
            </button>
            <button
              type="submit"
              :disabled="guardando"
              class="boton-duo-verde flex-1 py-2 text-xs border-b-4 active:border-b-0 active:translate-y-1"
            >
              {{ guardando ? '...' : editando ? 'Guardar' : '+ Agregar' }}
            </button>
          </div>
        </div>
      </form>
    </div>

    <!-- Lista de Artículos Pendientes -->
    <div v-if="pendientes.length === 0" class="tarjeta-duo p-8 text-center space-y-2">
      <div class="text-4xl">🛍️</div>
      <p class="font-black text-gray-700 dark:text-gray-200">No tienes compras pendientes</p>
      <p class="text-xs font-bold text-gray-400">
        Agrega arriba las cosas que quieres comprar cuando recibas tu próximo pago.
      </p>
    </div>

    <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      <div
        v-for="item in pendientes"
        :key="item.id"
        class="tarjeta-duo p-3.5 flex flex-col justify-between gap-2.5"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap mb-1">
              <span
                :class="[
                  'text-[10px] font-black px-2 py-0.5 rounded-full',
                  item.prioridad === 'alta'
                    ? 'bg-red-100 text-duo-rojo dark:bg-red-950/50'
                    : item.prioridad === 'media'
                      ? 'bg-amber-100 text-duo-naranja dark:bg-amber-950/50'
                      : 'bg-emerald-100 text-matcha-verde dark:bg-emerald-950/50'
                ]"
              >
                {{ item.prioridad === 'alta' ? '🔴 Alta' : item.prioridad === 'media' ? '🟡 Media' : '🟢 Baja' }}
              </span>
              <span
                v-if="item.categoria"
                class="text-[10px] font-black px-2 py-0.5 rounded-full bg-gray-100 dark:bg-duo-oscuro-fondo text-gray-600 dark:text-gray-300"
              >
                {{ item.categoria.icono }} {{ item.categoria.nombre }}
              </span>
            </div>

            <h4 class="text-sm font-black text-gray-900 dark:text-white break-words">
              {{ item.titulo }}
            </h4>
            <p v-if="item.nota" class="text-[11px] font-bold text-gray-400 break-words">
              {{ item.nota }}
            </p>
          </div>

          <div class="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              @click="iniciarEdicion(item)"
              class="w-7 h-7 rounded-lg bg-gray-100 dark:bg-duo-oscuro-fondo border border-duo-claro-borde dark:border-duo-oscuro-borde text-xs"
              title="Editar"
            >
              ✏️
            </button>
            <button
              type="button"
              @click="borrarItem(item)"
              class="w-7 h-7 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs text-red-500"
              title="Eliminar"
            >
              🗑️
            </button>
          </div>
        </div>

        <div class="pt-2 border-t border-duo-claro-borde/60 dark:border-duo-oscuro-borde flex items-center justify-between gap-2">
          <div>
            <template v-if="item.precioEstimado !== null">
              <span class="text-sm font-black text-gray-900 dark:text-white">
                {{ item.moneda === 'VES' ? `Bs. ${item.precioEstimado.toFixed(2)}` : `$${item.precioEstimado.toFixed(2)}` }}
              </span>
              <span v-if="item.equivalenteUsdHoy !== null" class="text-[10px] font-bold text-gray-400 block">
                {{
                  item.moneda === 'VES'
                    ? `≈ $${item.equivalenteUsdHoy.toFixed(2)} USD`
                    : `≈ Bs. ${item.equivalenteVesHoy?.toFixed(2)}`
                }}
              </span>
            </template>
            <span v-else class="text-xs font-bold text-gray-400 italic">
              Sin precio definido
            </span>
          </div>

          <button
            type="button"
            @click="abrirModalComprar(item)"
            class="boton-duo-verde px-3 py-1.5 text-xs border-b-4 active:border-b-0 active:translate-y-1"
          >
            ✅ Ya lo compré
          </button>
        </div>
      </div>
    </div>

    <!-- Ya comprados -->
    <div v-if="comprados.length > 0" class="space-y-2">
      <h3 class="text-xs font-black uppercase tracking-wider text-gray-400 px-1">
        ✓ Comprados recientemente ({{ comprados.length }})
      </h3>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div
          v-for="item in comprados.slice(0, 6)"
          :key="item.id"
          class="p-3 rounded-2xl bg-white/60 dark:bg-duo-oscuro-tarjeta/60 border border-duo-claro-borde dark:border-duo-oscuro-borde flex items-center justify-between gap-2 opacity-75"
        >
          <div class="min-w-0">
            <span class="text-xs font-black text-gray-600 dark:text-gray-300 line-through block truncate">
              {{ item.titulo }}
            </span>
            <span v-if="item.precioEstimado !== null" class="text-[10px] font-bold text-gray-400">
              {{ item.moneda === 'VES' ? `Bs. ${item.precioEstimado.toFixed(2)}` : `$${item.precioEstimado.toFixed(2)}` }}
            </span>
          </div>
          <div class="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              @click="reactivarItem(item)"
              class="text-[10px] font-black text-duo-azul px-2 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/40"
            >
              ↩️ Pendiente
            </button>
            <button
              type="button"
              @click="borrarItem(item)"
              class="text-xs text-red-500 px-1.5"
            >
              🗑️
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- MODAL CONFIRMAR COMPRA -->
    <div
      v-if="itemParaComprar"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
    >
      <div class="relative w-full max-w-sm tarjeta-duo p-5 space-y-4">
        <button
          type="button"
          @click="itemParaComprar = null"
          class="absolute top-3.5 right-3.5 text-gray-400 font-black"
        >
          ✕
        </button>

        <div>
          <span class="text-2xl">🎉</span>
          <h3 class="text-lg font-black text-gray-900 dark:text-white mt-1">
            Marcar "{{ itemParaComprar.titulo }}" como comprado
          </h3>
        </div>

        <label
          v-if="tiendaFinanzas.cuentas.length > 0"
          class="flex items-center justify-between p-3 rounded-2xl bg-gray-50 dark:bg-duo-oscuro-fondo border-2 border-duo-claro-borde dark:border-duo-oscuro-borde cursor-pointer"
        >
          <div>
            <span class="text-xs font-black text-gray-900 dark:text-white block">
              Descontar como gasto de una cuenta
            </span>
            <span class="text-[11px] font-bold text-gray-400">
              Se registrará automáticamente en tu historial
            </span>
          </div>
          <input v-model="descontarDeCuenta" type="checkbox" class="w-5 h-5 accent-duo-verde" />
        </label>

        <div v-if="descontarDeCuenta && tiendaFinanzas.cuentas.length > 0" class="space-y-2.5">
          <div class="flex gap-2">
            <input
              v-model.number="montoPagadoCompra"
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="Monto pagado"
              class="flex-1 px-3 py-2 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-black text-sm text-gray-900 dark:text-white"
            />
            <select
              v-model="monedaPagadaCompra"
              class="px-2.5 py-2 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-black text-xs text-gray-900 dark:text-white"
            >
              <option value="USD">USD</option>
              <option value="VES">Bs.</option>
              <option value="USDT">USDT</option>
            </select>
          </div>

          <select
            v-model="cuentaIdCompra"
            class="w-full px-3 py-2.5 rounded-xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde bg-gray-50 dark:bg-duo-oscuro-fondo font-bold text-xs text-gray-900 dark:text-white"
          >
            <option v-for="c in tiendaFinanzas.cuentas" :key="c.id" :value="c.id">
              {{ c.icono }} {{ c.nombre }} ({{ c.moneda }})
            </option>
          </select>
        </div>

        <div class="flex items-center gap-2 pt-1">
          <button
            type="button"
            @click="itemParaComprar = null"
            class="boton-duo-blanco flex-1 py-2.5 text-xs border-b-4 active:border-b-0 active:translate-y-1"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="confirmarCompra"
            :disabled="procesandoCompra"
            class="boton-duo-verde flex-1 py-2.5 text-xs border-b-4 active:border-b-0 active:translate-y-1"
          >
            {{ procesandoCompra ? 'Guardando...' : 'Confirmar ✅' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
