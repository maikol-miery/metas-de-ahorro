<script setup lang="ts">
import { computed } from 'vue'
import { usarTiendaAhorro } from '~/stores/usarTiendaAhorro'

const tienda = usarTiendaAhorro()
const modoColor = useColorMode()
const route = useRoute()

const esRutaFinanzas = computed(() => route.path.startsWith('/finanzas'))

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
      <NuxtLink to="/" class="flex items-center gap-1.5 sm:gap-3 group min-w-0">
        <LogoMatcha tamano="md" variante="verde" class="shadow-sm group-hover:scale-105 flex-shrink-0" />
        <div class="min-w-0 hidden xs:block sm:block">
          <span class="text-sm sm:text-xl font-black tracking-tight text-gray-900 dark:text-white flex items-center gap-0.5 truncate">
            Metas<span class="text-matcha-verde">Ahorro</span>
          </span>
          <span class="hidden sm:block text-[10px] font-bold tracking-wider uppercase text-gray-400 dark:text-duo-oscuro-muted -mt-1">
            Gamificado en USD ($)
          </span>
        </div>
      </NuxtLink>

      <!-- Controles de la barra derecha -->
      <div class="flex items-center gap-1.5 sm:gap-2.5 flex-shrink-0">
        <!-- Acceso directo Finanzas <-> Metas -->
        <NuxtLink
          v-if="tienda.usuario"
          :to="esRutaFinanzas ? '/' : '/finanzas'"
          :class="[
            'px-2.5 sm:px-3 py-1.5 rounded-2xl border-2 border-b-4 active:border-b-0 active:translate-y-1 font-black text-xs sm:text-sm flex items-center gap-1 transition-all select-none',
            esRutaFinanzas
              ? 'bg-matcha-verde text-white border-matcha-verde-sombra'
              : 'bg-duo-azul text-white border-duo-azul-sombra'
          ]"
        >
          <span>{{ esRutaFinanzas ? '🎯' : '💰' }}</span>
          <span>{{ esRutaFinanzas ? 'Metas' : 'Finanzas' }}</span>
        </NuxtLink>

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
  </header>
</template>
