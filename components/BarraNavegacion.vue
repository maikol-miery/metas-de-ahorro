<script setup lang="ts">
import { computed } from 'vue'
import { usarTiendaAhorro } from '~/stores/usarTiendaAhorro'

const tienda = usarTiendaAhorro()
const modoColor = useColorMode()
const route = useRoute()

const esRutaFinanzas = computed(() => route.path.startsWith('/finanzas'))
const esRutaVacas = computed(() => route.path.startsWith('/vacas') || (route.path === '/' && route.query.vista === 'vacas'))
const esRutaMetas = computed(() => !esRutaFinanzas.value && !esRutaVacas.value && (route.path === '/' || route.path.startsWith('/metas')))

const esModoOscuro = computed({
  get: () => modoColor.value === 'dark',
  set: (val: boolean) => {
    modoColor.preference = val ? 'dark' : 'light'
  }
})

function alternarTema() {
  esModoOscuro.value = !esModoOscuro.value
}

async function cerrarSesion() {
  await tienda.cerrarSesion()
  navigateTo('/login')
}
</script>

<template>
  <header class="sticky top-0 z-40 w-full bg-white/90 dark:bg-duo-oscuro-fondo/90 backdrop-blur-md border-b-2 border-duo-claro-borde dark:border-duo-oscuro-borde transition-colors">
    <div class="max-w-5xl mx-auto px-3 sm:px-5 lg:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
      <!-- Logo y Título -->
      <NuxtLink to="/" class="flex items-center gap-2 sm:gap-3 group min-w-0">
        <LogoMatcha tamano="md" variante="verde" class="shadow-sm group-hover:scale-105 flex-shrink-0" />
        <div class="min-w-0">
          <span class="text-lg sm:text-xl font-black tracking-tight text-gray-900 dark:text-white flex items-center gap-0.5 truncate">
            Metas<span class="text-matcha-verde">Ahorro</span>
          </span>
          <span class="hidden sm:block text-[10px] font-bold tracking-wider uppercase text-gray-400 dark:text-duo-oscuro-muted -mt-1">
            Gamificado en USD ($)
          </span>
        </div>
      </NuxtLink>

      <!-- Navegación Principal Desktop (Mis Metas, Las Vacas, Finanzas) -->
      <nav
        v-if="tienda.usuario"
        class="hidden md:flex items-center gap-1.5 bg-gray-100/80 dark:bg-duo-oscuro-tarjeta p-1 rounded-2xl border-2 border-duo-claro-borde dark:border-duo-oscuro-borde"
      >
        <NuxtLink
          to="/"
          :class="[
            'px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all',
            esRutaMetas
              ? 'bg-matcha-verde text-white border-b-2 border-matcha-verde-sombra shadow-sm'
              : 'text-gray-600 dark:text-gray-300 hover:bg-white/70 dark:hover:bg-duo-oscuro-fondo/60'
          ]"
        >
          <span>🎯</span>
          <span>Mis Metas</span>
        </NuxtLink>

        <NuxtLink
          to="/?vista=vacas"
          :class="[
            'px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all',
            esRutaVacas
              ? 'bg-duo-amarillo text-gray-900 border-b-2 border-duo-amarillo-sombra shadow-sm'
              : 'text-gray-600 dark:text-gray-300 hover:bg-white/70 dark:hover:bg-duo-oscuro-fondo/60'
          ]"
        >
          <span>🥩</span>
          <span>Las Vacas</span>
        </NuxtLink>

        <NuxtLink
          to="/finanzas"
          :class="[
            'px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all',
            esRutaFinanzas
              ? 'bg-duo-azul text-white border-b-2 border-duo-azul-sombra shadow-sm'
              : 'text-gray-600 dark:text-gray-300 hover:bg-white/70 dark:hover:bg-duo-oscuro-fondo/60'
          ]"
        >
          <span>💰</span>
          <span>Finanzas</span>
        </NuxtLink>
      </nav>

      <!-- Controles de la barra derecha -->
      <div class="flex items-center gap-1.5 sm:gap-3 flex-shrink-0">
        <!-- Racha de Quincenas -->
        <div 
          v-if="tienda.usuario"
          class="flex items-center gap-1 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border-2 border-duo-amarillo-sombra border-b-4 text-duo-naranja font-black text-xs sm:text-sm select-none"
          title="Racha de quincenas ahorrando activamente"
        >
          <span class="text-base sm:text-lg animate-pulse">🔥</span>
          <span>{{ tienda.usuario.rachaQuincenas }}</span>
        </div>

        <!-- Botón Modo Claro / Oscuro 3D -->
        <button
          type="button"
          @click="alternarTema"
          class="p-1.5 sm:p-2 w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gray-100 dark:bg-duo-oscuro-tarjeta border-2 border-duo-claro-borde dark:border-duo-oscuro-borde border-b-4 active:border-b-2 active:translate-y-1 flex items-center justify-center text-gray-700 dark:text-yellow-400 font-bold transition-all"
          :title="esModoOscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
          aria-label="Cambiar tema de color"
        >
          <span v-if="esModoOscuro">☀️</span>
          <span v-else>🌙</span>
        </button>

        <!-- Perfil y Salir -->
        <div v-if="tienda.usuario" class="flex items-center gap-1.5 sm:gap-2">
          <div
            class="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl border-2 border-b-4 flex items-center justify-center text-white font-black text-sm sm:text-base shadow-sm"
            :style="{ backgroundColor: tienda.usuario.colorAvatar, borderColor: 'rgba(0,0,0,0.2)' }"
            :title="tienda.usuario.nombre + (tienda.usuario.nombreUsuario ? ' (@' + tienda.usuario.nombreUsuario + ')' : '')"
          >
            {{ tienda.usuario.nombre.charAt(0).toUpperCase() }}
          </div>

          <button
            type="button"
            @click="cerrarSesion"
            class="p-1.5 sm:p-2 w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-red-50 dark:bg-red-950/30 border-2 border-red-300 dark:border-red-800 border-b-4 active:border-b-2 active:translate-y-1 flex items-center justify-center text-red-500 font-black text-sm transition-all"
            title="Cerrar sesión"
          >
            🚪
          </button>
        </div>
      </div>
    </div>

    <!-- Barra de Navegación Rápida Móvil (Mis Metas / Las Vacas / Finanzas) -->
    <nav
      v-if="tienda.usuario"
      class="md:hidden border-t border-duo-claro-borde dark:border-duo-oscuro-borde bg-white/95 dark:bg-duo-oscuro-fondo/95 px-3 py-1.5"
    >
      <div class="grid grid-cols-3 gap-1.5 max-w-md mx-auto">
        <NuxtLink
          to="/"
          :class="[
            'py-1.5 px-2 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition-all',
            esRutaMetas
              ? 'bg-matcha-verde text-white border-b-2 border-matcha-verde-sombra'
              : 'bg-gray-100 dark:bg-duo-oscuro-tarjeta text-gray-600 dark:text-gray-300'
          ]"
        >
          <span>🎯</span>
          <span>Mis Metas</span>
        </NuxtLink>

        <NuxtLink
          to="/?vista=vacas"
          :class="[
            'py-1.5 px-2 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition-all',
            esRutaVacas
              ? 'bg-duo-amarillo text-gray-900 border-b-2 border-duo-amarillo-sombra'
              : 'bg-gray-100 dark:bg-duo-oscuro-tarjeta text-gray-600 dark:text-gray-300'
          ]"
        >
          <span>🥩</span>
          <span>Las Vacas</span>
        </NuxtLink>

        <NuxtLink
          to="/finanzas"
          :class="[
            'py-1.5 px-2 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition-all',
            esRutaFinanzas
              ? 'bg-duo-azul text-white border-b-2 border-duo-azul-sombra'
              : 'bg-gray-100 dark:bg-duo-oscuro-tarjeta text-gray-600 dark:text-gray-300'
          ]"
        >
          <span>💰</span>
          <span>Finanzas</span>
        </NuxtLink>
      </div>
    </nav>
  </header>
</template>
