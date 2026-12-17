import { defineStore } from 'pinia'

export interface TasaBcvInfo {
  id: number
  fuente: string
  valorBsPorUsd: number
  fechaActualizacion: string
  desdeCache?: boolean
}

export interface CuentaFinanzaInfo {
  id: number
  usuarioId: number
  nombre: string
  proposito: string | null
  moneda: 'VES' | 'USD' | 'USDT'
  saldoActual: number
  icono: string
  color: string
  esPrincipal: boolean
  activa: boolean
  equivalenteUsdHoy: number
  equivalenteVesHoy: number
}

export interface CategoriaFinanzaInfo {
  id: number
  usuarioId: number
  nombre: string
  icono: string
  color: string
  tipo: 'ingreso' | 'gasto'
  activa: boolean
}

export interface IngresoFijoInfo {
  id: number
  cuentaId: number
  categoriaId: number | null
  titulo: string
  montoEsperado: number
  moneda: 'VES' | 'USD'
  frecuencia: 'semanal' | 'quincenal' | 'mensual'
  diaEsperado: number
  activo: boolean
  cuenta?: { id: number; nombre: string; moneda: string; icono: string; color: string }
  categoria?: { id: number; nombre: string; icono: string; color: string } | null
}

export interface CobroProgramadoInfo {
  id: number
  ingresoFijoId: number
  fechaEsperada: string
  fechaRecibida: string | null
  montoRecibido: number | null
  estado: 'pendiente' | 'recibido' | 'atrasado'
  ingresoFijo?: IngresoFijoInfo
}

export interface EgresoFijoInfo {
  id: number
  cuentaId: number
  categoriaId: number | null
  titulo: string
  montoEstimado: number
  moneda: 'VES' | 'USD'
  diaEsperado: number
  activo: boolean
  cuenta?: { id: number; nombre: string; moneda: string; icono: string; color: string }
  categoria?: { id: number; nombre: string; icono: string; color: string } | null
}

export interface PagoEgresoProgramadoInfo {
  id: number
  egresoFijoId: number
  fechaEsperada: string
  fechaPagada: string | null
  montoPagado: number | null
  estado: 'pendiente' | 'pagado'
  egresoFijo?: EgresoFijoInfo
}

export interface MovimientoFinanzaInfo {
  id: number
  cuentaId: number | null
  cuentaDestinoId: number | null
  categoriaId: number | null
  tipo: 'ingreso' | 'gasto' | 'transferencia'
  montoOriginal: number
  monedaOriginal: 'VES' | 'USD' | 'USDT'
  tasaBcv: number
  montoUsd: number
  montoVes: number
  descripcion: string
  referencia: string | null
  banco: string | null
  origen: 'web' | 'telegram'
  comprobanteUrl: string | null
  estadoTelegram: 'pendiente_tipo' | 'pendiente_categoria' | 'pendiente_cuenta' | 'confirmado'
  fechaMovimiento: string
  cuenta?: { id: number; nombre: string; moneda: string; icono: string; color: string } | null
  cuentaDestino?: { id: number; nombre: string; moneda: string; icono: string; color: string } | null
  categoria?: { id: number; nombre: string; icono: string; color: string; tipo: string } | null
}

export interface DesgloseCategoriaInfo {
  categoriaId: number | null
  nombre: string
  icono: string
  color: string
  tipo: 'ingreso' | 'gasto'
  totalUsd: number
  totalVes: number
  cantidad: number
  porcentaje: number
}

export interface CompraPendienteInfo {
  id: number
  categoriaId: number | null
  titulo: string
  precioEstimado: number | null
  moneda: 'USD' | 'VES'
  prioridad: 'alta' | 'media' | 'baja'
  nota: string | null
  estado: 'pendiente' | 'comprado'
  fechaComprado: string | null
  equivalenteUsdHoy: number | null
  equivalenteVesHoy: number | null
  categoria?: { id: number; nombre: string; icono: string; color: string } | null
}

export interface ResumenFinanzas {
  tasa: TasaBcvInfo
  balanceTotalUsdHoy: number
  balanceTotalVesHoy: number
  estadisticasMes: {
    ingresosUsd: number
    ingresosVes: number
    gastosUsd: number
    gastosVes: number
    netoUsd: number
  }
  desgloseCategorias: DesgloseCategoriaInfo[]
  comprasResumen: {
    cantidadPendientes: number
    totalEstimadoUsd: number
    totalEstimadoVes: number
  }
  cuentas: CuentaFinanzaInfo[]
  categorias: CategoriaFinanzaInfo[]
  cobrosPendientes: CobroProgramadoInfo[]
  pagosPendientes: PagoEgresoProgramadoInfo[]
  ingresosFijos: IngresoFijoInfo[]
  egresosFijos: EgresoFijoInfo[]
  telegram: {
    vinculado: boolean
    codigoVinculacion: string | null
  }
}

export const usarTiendaFinanzas = defineStore('finanzas', {
  state: () => ({
    tasa: null as TasaBcvInfo | null,
    balanceTotalUsdHoy: 0,
    balanceTotalVesHoy: 0,
    estadisticasMes: {
      ingresosUsd: 0,
      ingresosVes: 0,
      gastosUsd: 0,
      gastosVes: 0,
      netoUsd: 0
    },
    cuentas: [] as CuentaFinanzaInfo[],
    categorias: [] as CategoriaFinanzaInfo[],
    cobrosPendientes: [] as CobroProgramadoInfo[],
    pagosPendientes: [] as PagoEgresoProgramadoInfo[],
    ingresosFijos: [] as IngresoFijoInfo[],
    egresosFijos: [] as EgresoFijoInfo[],
    movimientos: [] as MovimientoFinanzaInfo[],
    desgloseCategorias: [] as DesgloseCategoriaInfo[],
    comprasResumen: {
      cantidadPendientes: 0,
      totalEstimadoUsd: 0,
      totalEstimadoVes: 0
    },
    compras: [] as CompraPendienteInfo[],
    totalPendienteUsd: 0,
    totalPendienteVes: 0,
    telegram: {
      vinculado: false,
      codigoVinculacion: null as string | null
    },
    cargando: false,
    refrescandoTasa: false
  }),

  getters: {
    categoriasIngreso: (state) => state.categorias.filter((c) => c.tipo === 'ingreso'),
    categoriasGasto: (state) => state.categorias.filter((c) => c.tipo === 'gasto'),
    totalPendientes: (state) => state.cobrosPendientes.length + state.pagosPendientes.length
  },

  actions: {
    limpiarEstado() {
      this.cuentas = []
      this.categorias = []
      this.cobrosPendientes = []
      this.pagosPendientes = []
      this.ingresosFijos = []
      this.egresosFijos = []
      this.movimientos = []
      this.desgloseCategorias = []
      this.compras = []
      this.comprasResumen = { cantidadPendientes: 0, totalEstimadoUsd: 0, totalEstimadoVes: 0 }
      this.totalPendienteUsd = 0
      this.totalPendienteVes = 0
      this.balanceTotalUsdHoy = 0
      this.balanceTotalVesHoy = 0
      this.telegram = { vinculado: false, codigoVinculacion: null }
    },

    async cargarResumen() {
      this.cargando = true
      try {
        const res = await $fetch<ResumenFinanzas>('/api/finanzas/resumen')
        this.tasa = res.tasa
        this.balanceTotalUsdHoy = res.balanceTotalUsdHoy
        this.balanceTotalVesHoy = res.balanceTotalVesHoy
        this.estadisticasMes = res.estadisticasMes
        this.desgloseCategorias = res.desgloseCategorias || []
        this.comprasResumen = res.comprasResumen || { cantidadPendientes: 0, totalEstimadoUsd: 0, totalEstimadoVes: 0 }
        this.cuentas = res.cuentas
        this.categorias = res.categorias
        this.cobrosPendientes = res.cobrosPendientes
        this.pagosPendientes = res.pagosPendientes
        this.ingresosFijos = res.ingresosFijos
        this.egresosFijos = res.egresosFijos
        this.telegram = res.telegram
      } finally {
        this.cargando = false
      }
    },

    async cargarMovimientos(filtros?: {
      cuentaId?: number | ''
      categoriaId?: number | ''
      tipo?: string
      origen?: string
    }) {
      const params = new URLSearchParams()
      if (filtros?.cuentaId) params.set('cuentaId', String(filtros.cuentaId))
      if (filtros?.categoriaId) params.set('categoriaId', String(filtros.categoriaId))
      if (filtros?.tipo) params.set('tipo', filtros.tipo)
      if (filtros?.origen) params.set('origen', filtros.origen)
      const qs = params.toString()
      const res = await $fetch<{ movimientos: MovimientoFinanzaInfo[] }>(
        `/api/finanzas/movimientos${qs ? `?${qs}` : ''}`
      )
      this.movimientos = res.movimientos
      return res.movimientos
    },

    async refrescarTasaBcv() {
      this.refrescandoTasa = true
      try {
        const res = await $fetch<{ tasa: TasaBcvInfo }>('/api/finanzas/tasa?refrescar=1')
        this.tasa = res.tasa
        await this.cargarResumen()
      } finally {
        this.refrescandoTasa = false
      }
    },

    async actualizarTasaManual(valorBsPorUsd: number) {
      const res = await $fetch<{ mensaje: string; tasa: TasaBcvInfo }>('/api/finanzas/tasa', {
        method: 'POST',
        body: { valorBsPorUsd, fuente: 'Manual' }
      })
      this.tasa = res.tasa
      await this.cargarResumen()
      return res
    },

    // Cuentas
    async crearCuenta(datos: {
      nombre: string
      proposito?: string
      moneda: 'VES' | 'USD' | 'USDT'
      saldoActual: number
      icono: string
      color: string
      esPrincipal: boolean
    }) {
      const res = await $fetch('/api/finanzas/cuentas', { method: 'POST', body: datos })
      await this.cargarResumen()
      return res
    },

    async editarCuenta(id: number, datos: Partial<CuentaFinanzaInfo>) {
      const res = await $fetch(`/api/finanzas/cuentas/${id}`, { method: 'PUT', body: datos })
      await this.cargarResumen()
      return res
    },

    async eliminarOArchivarCuenta(id: number) {
      const res = await $fetch(`/api/finanzas/cuentas/${id}`, { method: 'DELETE' })
      await this.cargarResumen()
      return res
    },

    async cargarCuentasSugeridas() {
      const res = await $fetch<{ mensaje: string }>('/api/finanzas/cuentas/plantilla', { method: 'POST' })
      await this.cargarResumen()
      return res
    },

    // Categorías
    async crearCategoria(datos: { nombre: string; icono: string; color: string; tipo: 'ingreso' | 'gasto' }) {
      const res = await $fetch('/api/finanzas/categorias', { method: 'POST', body: datos })
      await this.cargarResumen()
      return res
    },

    async editarCategoria(id: number, datos: Partial<CategoriaFinanzaInfo>) {
      const res = await $fetch(`/api/finanzas/categorias/${id}`, { method: 'PUT', body: datos })
      await this.cargarResumen()
      return res
    },

    async eliminarCategoria(id: number) {
      const res = await $fetch(`/api/finanzas/categorias/${id}`, { method: 'DELETE' })
      await this.cargarResumen()
      return res
    },

    async cargarCategoriasSugeridas() {
      const res = await $fetch<{ mensaje: string }>('/api/finanzas/categorias/plantilla', { method: 'POST' })
      await this.cargarResumen()
      return res
    },

    // Movimientos
    async registrarMovimiento(datos: {
      cuentaId: number
      cuentaDestinoId?: number | null
      categoriaId?: number | null
      tipo: 'ingreso' | 'gasto' | 'transferencia'
      montoOriginal: number
      monedaOriginal: 'VES' | 'USD' | 'USDT'
      descripcion: string
      referencia?: string | null
      banco?: string | null
    }) {
      const res = await $fetch('/api/finanzas/movimientos', { method: 'POST', body: datos })
      await Promise.all([this.cargarResumen(), this.cargarMovimientos()])
      return res
    },

    async editarMovimiento(
      id: number,
      datos: {
        cuentaId: number
        cuentaDestinoId?: number | null
        categoriaId?: number | null
        tipo: 'ingreso' | 'gasto' | 'transferencia'
        montoOriginal: number
        monedaOriginal: 'VES' | 'USD' | 'USDT'
        descripcion: string
        referencia?: string | null
        banco?: string | null
      }
    ) {
      const res = await $fetch(`/api/finanzas/movimientos/${id}`, { method: 'PUT', body: datos })
      await Promise.all([this.cargarResumen(), this.cargarMovimientos()])
      return res
    },

    async eliminarMovimiento(id: number) {
      const res = await $fetch<{ mensaje: string }>(`/api/finanzas/movimientos/${id}`, {
        method: 'DELETE'
      })
      await Promise.all([this.cargarResumen(), this.cargarMovimientos()])
      return res
    },

    // Ingresos y Egresos Fijos
    async crearIngresoFijo(datos: {
      cuentaId: number
      categoriaId?: number | null
      titulo: string
      montoEsperado: number
      moneda: 'VES' | 'USD'
      frecuencia: 'semanal' | 'quincenal' | 'mensual'
      diaEsperado: number
    }) {
      const res = await $fetch('/api/finanzas/ingresos-fijos', { method: 'POST', body: datos })
      await this.cargarResumen()
      return res
    },

    async editarIngresoFijo(
      id: number,
      datos: {
        cuentaId: number
        categoriaId?: number | null
        titulo: string
        montoEsperado: number
        moneda: 'VES' | 'USD'
        frecuencia: 'semanal' | 'quincenal' | 'mensual'
        diaEsperado: number
      }
    ) {
      const res = await $fetch(`/api/finanzas/ingresos-fijos/${id}`, { method: 'PUT', body: datos })
      await this.cargarResumen()
      return res
    },

    async eliminarIngresoFijo(id: number) {
      const res = await $fetch(`/api/finanzas/ingresos-fijos/${id}`, { method: 'DELETE' })
      await this.cargarResumen()
      return res
    },

    async confirmarCobro(cobroId: number, montoRecibido?: number) {
      const res = await $fetch(`/api/finanzas/cobros/${cobroId}/confirmar`, {
        method: 'POST',
        body: montoRecibido ? { montoRecibido } : {}
      })
      await Promise.all([this.cargarResumen(), this.cargarMovimientos()])
      return res
    },

    async crearEgresoFijo(datos: {
      cuentaId: number
      categoriaId?: number | null
      titulo: string
      montoEstimado: number
      moneda: 'VES' | 'USD'
      diaEsperado: number
    }) {
      const res = await $fetch('/api/finanzas/egresos-fijos', { method: 'POST', body: datos })
      await this.cargarResumen()
      return res
    },

    async editarEgresoFijo(
      id: number,
      datos: {
        cuentaId: number
        categoriaId?: number | null
        titulo: string
        montoEstimado: number
        moneda: 'VES' | 'USD'
        diaEsperado: number
      }
    ) {
      const res = await $fetch(`/api/finanzas/egresos-fijos/${id}`, { method: 'PUT', body: datos })
      await this.cargarResumen()
      return res
    },

    async eliminarEgresoFijo(id: number) {
      const res = await $fetch(`/api/finanzas/egresos-fijos/${id}`, { method: 'DELETE' })
      await this.cargarResumen()
      return res
    },

    async confirmarPagoEgreso(pagoId: number, montoPagado?: number) {
      const res = await $fetch(`/api/finanzas/egresos-programados/${pagoId}/confirmar`, {
        method: 'POST',
        body: montoPagado ? { montoPagado } : {}
      })
      await Promise.all([this.cargarResumen(), this.cargarMovimientos()])
      return res
    },

    // Telegram
    async generarCodigoTelegram() {
      const res = await $fetch<{ mensaje: string; codigo: string; comando: string }>(
        '/api/finanzas/telegram/generar-codigo',
        { method: 'POST' }
      )
      this.telegram.codigoVinculacion = res.codigo
      return res
    },

    async desvincularTelegram() {
      const res = await $fetch<{ mensaje: string }>('/api/finanzas/telegram/desvincular', {
        method: 'DELETE'
      })
      this.telegram = { vinculado: false, codigoVinculacion: null }
      return res
    },

    // Lista de Compras Pendientes
    async cargarCompras() {
      const res = await $fetch<{
        compras: CompraPendienteInfo[]
        totalPendienteUsd: number
        totalPendienteVes: number
      }>('/api/finanzas/compras')
      this.compras = res.compras
      this.totalPendienteUsd = res.totalPendienteUsd
      this.totalPendienteVes = res.totalPendienteVes
      return res.compras
    },

    async crearCompra(datos: {
      titulo: string
      precioEstimado?: number | null
      moneda?: 'USD' | 'VES'
      prioridad?: 'alta' | 'media' | 'baja'
      categoriaId?: number | null
      nota?: string | null
    }) {
      const res = await $fetch('/api/finanzas/compras', { method: 'POST', body: datos })
      await Promise.all([this.cargarCompras(), this.cargarResumen()])
      return res
    },

    async editarCompra(id: number, datos: Partial<CompraPendienteInfo>) {
      const res = await $fetch(`/api/finanzas/compras/${id}`, { method: 'PUT', body: datos })
      await Promise.all([this.cargarCompras(), this.cargarResumen()])
      return res
    },

    async eliminarCompra(id: number) {
      const res = await $fetch(`/api/finanzas/compras/${id}`, { method: 'DELETE' })
      await Promise.all([this.cargarCompras(), this.cargarResumen()])
      return res
    },

    async marcarCompraRealizada(
      id: number,
      datos?: {
        registrarGasto?: boolean
        cuentaId?: number
        montoPagado?: number
        monedaPagada?: 'USD' | 'VES' | 'USDT'
      }
    ) {
      const res = await $fetch(`/api/finanzas/compras/${id}/comprar`, {
        method: 'POST',
        body: datos || {}
      })
      await Promise.all([this.cargarCompras(), this.cargarResumen(), this.cargarMovimientos()])
      return res
    }
  }
})
