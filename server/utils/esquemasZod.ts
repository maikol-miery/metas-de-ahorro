import { z } from 'zod'

export const esquemaRegistro = z.object({
  nombre: z
    .string()
    .min(2, 'El nombre debe tener al menos 2 caracteres')
    .max(100, 'El nombre es muy largo'),
  nombreUsuario: z
    .string()
    .min(3, 'El nombre de usuario debe tener al menos 3 caracteres')
    .max(30, 'El nombre de usuario es muy largo')
    .regex(/^@?[a-zA-Z0-9_]+$/, 'El usuario solo puede tener letras, números y guión bajo (ej. carlos_21)')
    .transform((val) => val.replace(/^@/, '').toLowerCase()),
  correo: z
    .string()
    .email('Ingresa un correo electrónico válido'),
  clave: z
    .string()
    .min(6, 'La contraseña debe tener al menos 6 caracteres'),
  colorAvatar: z
    .string()
    .default('#58CC02')
})

export const esquemaLogin = z.object({
  identificador: z.string().optional(),
  correo: z.string().optional(),
  clave: z
    .string()
    .min(1, 'Debes ingresar tu contraseña')
}).superRefine((data, ctx) => {
  if (!data.identificador && !data.correo) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['identificador'],
      message: 'Ingresa tu correo o nombre de usuario'
    })
  }
})

export const esquemaSubMeta = z.object({
  id: z.number().int().positive().optional(),
  titulo: z.string().min(1, 'El título de la etapa es requerido').max(120, 'El título es muy largo'),
  montoObjetivo: z.number().positive('El monto de la etapa debe ser mayor a 0'),
  icono: z.string().default('🎯')
})

export const esquemaCrearMeta = z.object({
  titulo: z
    .string()
    .min(2, 'El título de la meta debe tener al menos 2 caracteres')
    .max(150, 'El título es muy largo'),
  descripcion: z.string().optional().default(''),
  montoObjetivo: z
    .number()
    .positive('El monto objetivo debe ser mayor a 0'),
  topeMaximoCelda: z
    .number()
    .positive('El tope por cuadrito debe ser mayor a 0'),
  esCompartida: z.boolean().default(false),
  submetas: z.array(esquemaSubMeta).optional().default([])
})

export const esquemaEditarMeta = z.object({
  titulo: z
    .string()
    .min(2, 'El título de la meta debe tener al menos 2 caracteres')
    .max(150, 'El título es muy largo'),
  descripcion: z.string().optional().nullable().default(''),
  montoObjetivo: z
    .number()
    .positive('El monto objetivo debe ser mayor a 0'),
  topeMaximoCelda: z
    .number()
    .positive('El tope por cuadrito debe ser mayor a 0'),
  esCompartida: z.boolean().default(false),
  submetas: z.array(esquemaSubMeta).optional()
})

export const esquemaTacharCelda = z.object({
  celdaId: z.number().int().positive('ID de celda inválido'),
  nota: z.string().max(250).optional().default('')
})

export const esquemaAbonoLibre = z.object({
  monto: z.number().positive('El monto a abonar debe ser mayor a 0'),
  nota: z.string().max(250).optional().default('Abono libre')
})

export const esquemaInvitarColaborador = z.object({
  identificador: z.string().optional(),
  correo: z.string().optional()
}).superRefine((data, ctx) => {
  if (!data.identificador && !data.correo) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['identificador'],
      message: 'Ingresa el correo o nombre de usuario del amigo'
    })
  }
})

// ==========================================
// ESQUEMAS MÓDULO EVENTOS / LA VACA
// ==========================================

export const esquemaRubroVaca = z.object({
  concepto: z.string().min(1, 'El concepto del rubro es requerido'),
  monto: z.number().positive('El monto del rubro debe ser mayor a 0'),
  icono: z.string().default('🥩')
})

export const esquemaParticipanteVaca = z.object({
  nombreParticipante: z.string().min(1, 'El nombre del participante es requerido'),
  nombreUsuario: z.string().optional().nullable(),
  correo: z.string().optional().nullable(),
  colorAvatar: z.string().default('#58CC02'),
  usuarioId: z.number().nullable().optional(),
  esReceptorPago: z.boolean().default(false)
})

export const esquemaCrearVaca = z.object({
  titulo: z
    .string()
    .min(2, 'El título del evento debe tener al menos 2 caracteres')
    .max(150, 'El título es muy largo'),
  descripcion: z.string().optional().default(''),
  fechaEvento: z.string().optional().nullable(),
  pagosPorPersona: z.number().int().min(1).max(10).default(1),
  receptorPagoNombre: z
    .string()
    .min(1, 'Debes seleccionar quién recibirá el dinero (Tesorero/Receptor)'),
  receptorPagoUsuarioId: z.number().nullable().optional(),
  datosPagoMovil: z.string().optional().default(''),
  rubros: z.array(esquemaRubroVaca).min(1, 'Agrega al menos un rubro o gasto presupuestado'),
  participantes: z.array(esquemaParticipanteVaca).min(1, 'Agrega al menos un participante')
})

export const esquemaPagarCasillasVaca = z
  .object({
    casillasIds: z.array(z.number().int().positive()).min(1, 'Selecciona al menos una casilla para pagar'),
    metodoPago: z.enum(['comprobante', 'efectivo']),
    comprobanteUrl: z.string().optional().nullable(),
    referenciaPago: z.string().optional().nullable(),
    notaPago: z.string().optional().nullable()
  })
  .superRefine((datos, contexto) => {
    if (datos.metodoPago === 'comprobante') {
      if (!datos.comprobanteUrl || datos.comprobanteUrl.trim().length === 0) {
        contexto.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['comprobanteUrl'],
          message: 'Es 100% obligatorio adjuntar la foto o captura del comprobante de Pago Móvil'
        })
      }
      if (!datos.referenciaPago || datos.referenciaPago.trim().length === 0) {
        contexto.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['referenciaPago'],
          message: 'Debes ingresar los últimos dígitos o número de referencia del Pago Móvil'
        })
      }
    } else if (datos.metodoPago === 'efectivo') {
      if (!datos.notaPago || datos.notaPago.trim().length === 0) {
        contexto.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['notaPago'],
          message: 'Debes ingresar una nota confirmando a quién y en qué lugar se le entregó el efectivo'
        })
      }
    }
  })

export const esquemaVerificarPagoVaca = z.object({
  casillasIds: z.array(z.number().int().positive()).min(1, 'Selecciona al menos una casilla'),
  accion: z.enum(['verificar', 'rechazar']),
  motivoRechazo: z.string().optional().default('')
})

// ==========================================
// ESQUEMAS MÓDULO FINANZAS PERSONALES
// ==========================================

export const esquemaActualizarTasa = z.object({
  valorBsPorUsd: z.number().positive('La tasa BCV debe ser mayor a 0'),
  fuente: z.string().max(50).optional().default('Manual')
})

export const esquemaCrearCuentaFinanza = z.object({
  nombre: z.string().min(2, 'El nombre de la cuenta debe tener al menos 2 caracteres').max(120),
  proposito: z.string().max(150).optional().nullable().default(''),
  moneda: z.enum(['VES', 'USD', 'USDT']).default('VES'),
  saldoActual: z.number().default(0),
  icono: z.string().max(50).optional().default('🏦'),
  color: z.string().max(50).optional().default('#90AD2E'),
  esPrincipal: z.boolean().optional().default(false)
})

export const esquemaEditarCuentaFinanza = z.object({
  nombre: z.string().min(2, 'El nombre debe tener al menos 2 caracteres').max(120).optional(),
  proposito: z.string().max(150).optional().nullable(),
  moneda: z.enum(['VES', 'USD', 'USDT']).optional(),
  saldoActual: z.number().optional(),
  icono: z.string().max(50).optional(),
  color: z.string().max(50).optional(),
  esPrincipal: z.boolean().optional(),
  activa: z.boolean().optional()
})

export const esquemaCrearCategoriaFinanza = z.object({
  nombre: z.string().min(2, 'El nombre de la categoría debe tener al menos 2 caracteres').max(100),
  icono: z.string().max(50).optional().default('🏷️'),
  color: z.string().max(50).optional().default('#3B82F6'),
  tipo: z.enum(['ingreso', 'gasto'])
})

export const esquemaEditarCategoriaFinanza = z.object({
  nombre: z.string().min(2, 'El nombre debe tener al menos 2 caracteres').max(100).optional(),
  icono: z.string().max(50).optional(),
  color: z.string().max(50).optional(),
  tipo: z.enum(['ingreso', 'gasto']).optional(),
  activa: z.boolean().optional()
})

export const esquemaCrearIngresoFijo = z.object({
  cuentaId: z.number().int().positive('Selecciona una cuenta destino'),
  categoriaId: z.number().int().positive().optional().nullable(),
  titulo: z.string().min(2, 'El título del ingreso fijo es requerido').max(150),
  montoEsperado: z.number().positive('El monto esperado debe ser mayor a 0'),
  moneda: z.enum(['VES', 'USD']).default('USD'),
  frecuencia: z.enum(['semanal', 'quincenal', 'mensual']).default('quincenal'),
  diaEsperado: z.number().int().min(1).max(31).default(15)
})

export const esquemaConfirmarCobro = z.object({
  montoRecibido: z.number().positive('El monto recibido debe ser mayor a 0').optional(),
  fechaRecibida: z.string().optional(),
  cuentaId: z.number().int().positive().optional(),
  nota: z.string().max(255).optional()
})

export const esquemaCrearEgresoFijo = z.object({
  cuentaId: z.number().int().positive('Selecciona la cuenta donde se descuenta'),
  categoriaId: z.number().int().positive().optional().nullable(),
  titulo: z.string().min(2, 'El título del egreso fijo es requerido').max(150),
  montoEstimado: z.number().positive('El monto estimado debe ser mayor a 0'),
  moneda: z.enum(['VES', 'USD']).default('VES'),
  diaEsperado: z.number().int().min(1).max(31).default(1)
})

export const esquemaConfirmarPagoEgreso = z.object({
  montoPagado: z.number().positive('El monto pagado debe ser mayor a 0').optional(),
  fechaPagada: z.string().optional(),
  cuentaId: z.number().int().positive().optional(),
  nota: z.string().max(255).optional()
})

export const esquemaCrearMovimientoFinanza = z
  .object({
    cuentaId: z.number().int().positive('Selecciona una cuenta'),
    cuentaDestinoId: z.number().int().positive().optional().nullable(),
    categoriaId: z.number().int().positive().optional().nullable(),
    tipo: z.enum(['ingreso', 'gasto', 'transferencia']),
    montoOriginal: z.number().positive('El monto debe ser mayor a 0'),
    monedaOriginal: z.enum(['VES', 'USD', 'USDT']),
    descripcion: z.string().min(1, 'Ingresa una descripción').max(255),
    referencia: z.string().max(100).optional().nullable(),
    banco: z.string().max(120).optional().nullable(),
    comprobanteUrl: z.string().optional().nullable(),
    fechaMovimiento: z.string().optional()
  })
  .superRefine((datos, ctx) => {
    if (datos.tipo === 'transferencia') {
      if (!datos.cuentaDestinoId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['cuentaDestinoId'],
          message: 'Debes seleccionar la cuenta destino para la transferencia'
        })
      } else if (datos.cuentaDestinoId === datos.cuentaId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['cuentaDestinoId'],
          message: 'La cuenta origen y la cuenta destino deben ser distintas'
        })
      }
    }
  })

export const esquemaCrearCompraPendiente = z.object({
  titulo: z.string().min(1, 'Escribe qué necesitas comprar').max(150),
  precioEstimado: z.number().positive('El precio debe ser mayor a 0').nullable().optional(),
  moneda: z.enum(['USD', 'VES']).optional().default('USD'),
  prioridad: z.enum(['alta', 'media', 'baja']).optional().default('media'),
  categoriaId: z.number().int().positive().nullable().optional(),
  nota: z.string().max(255).nullable().optional()
})

export const esquemaEditarCompraPendiente = z.object({
  titulo: z.string().min(1, 'El título es requerido').max(150).optional(),
  precioEstimado: z.number().positive('El precio debe ser mayor a 0').nullable().optional(),
  moneda: z.enum(['USD', 'VES']).optional(),
  prioridad: z.enum(['alta', 'media', 'baja']).optional(),
  categoriaId: z.number().int().positive().nullable().optional(),
  nota: z.string().max(255).nullable().optional(),
  estado: z.enum(['pendiente', 'comprado']).optional()
})

export const esquemaComprarItemPendiente = z.object({
  registrarGasto: z.boolean().optional().default(false),
  cuentaId: z.number().int().positive().optional(),
  montoPagado: z.number().positive('El monto pagado debe ser mayor a 0').optional(),
  monedaPagada: z.enum(['USD', 'VES', 'USDT']).optional()
})
