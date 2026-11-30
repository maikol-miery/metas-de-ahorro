<script setup lang="ts">
import { onMounted } from 'vue'
import { usarTiendaAhorro } from '~/stores/usarTiendaAhorro'

const tienda = usarTiendaAhorro()

onMounted(async () => {
  await tienda.cargarPerfil()
})

useHead({
  title: 'Metas de Ahorro Gamificadas',
  meta: [
    { name: 'description', content: 'Ahorra en dólares con cuadrículas interactivas y gamificación estilo Duolingo' },
    { name: 'theme-color', content: '#90AD2E' },
    { name: 'mobile-web-app-capable', content: 'yes' },
    { name: 'apple-mobile-web-app-capable', content: 'yes' },
    { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
    { name: 'apple-mobile-web-app-title', content: 'Metas Ahorro' }
  ],
  link: [
    { rel: 'icon', type: 'image/svg+xml', href: '/icono.svg' },
    { rel: 'icon', type: 'image/png', sizes: '192x192', href: '/icono-192.png' },
    { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' }
  ]
})
</script>

<template>
  <div class="min-h-screen bg-duo-claro-fondo dark:bg-duo-oscuro-fondo text-gray-900 dark:text-gray-100 transition-colors flex flex-col font-sans">
    <NuxtPwaManifest />
    <BarraNavegacion />
    <main class="flex-1 w-full max-w-5xl mx-auto px-3 sm:px-5 lg:px-6 py-4 sm:py-8">
      <NuxtPage />
    </main>
    <footer class="py-6 text-center text-xs font-bold text-gray-400 dark:text-gray-600 border-t border-duo-claro-borde dark:border-duo-oscuro-borde">
      DEVELOPMENT BY: ING. MAIKOL MIERY
    </footer>
  </div>
</template>
