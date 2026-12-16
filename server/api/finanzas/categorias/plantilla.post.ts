import { CategoriaFinanza } from '../../../models'

const CATEGORIAS_SUGERIDAS = [
  // Ingresos
  { nombre: 'Quincena', icono: '💼', color: '#90AD2E', tipo: 'ingreso' as const },
  { nombre: 'Emprendimiento', icono: '🚀', color: '#3B82F6', tipo: 'ingreso' as const },
  { nombre: 'Streaming', icono: '🎬', color: '#9333EA', tipo: 'ingreso' as const },
  { nombre: 'Otros Ingresos', icono: '✨', color: '#E6A823', tipo: 'ingreso' as const },
  // Gastos
  { nombre: 'Comida', icono: '🍔', color: '#D97706', tipo: 'gasto' as const },
  { nombre: 'Transporte', icono: '🚌', color: '#3B82F6', tipo: 'gasto' as const },
  { nombre: 'Moto', icono: '🏍️', color: '#E11D48', tipo: 'gasto' as const },
  { nombre: 'Comisiones', icono: '🏦', color: '#64748B', tipo: 'gasto' as const },
  { nombre: 'Mercado', icono: '🛒', color: '#16A34A', tipo: 'gasto' as const },
  { nombre: 'Salidas', icono: '🎉', color: '#EC4899', tipo: 'gasto' as const }
]

export default defineEventHandler(async (event) => {
  const sesion = event.context.usuario
  if (!sesion) {
    throw createError({ statusCode: 401, statusMessage: 'No autenticado' })
  }

  const existentes = await CategoriaFinanza.findAll({
    where: { usuarioId: sesion.id, activa: true },
    attributes: ['nombre', 'tipo']
  })
  const claves = new Set(existentes.map((c) => `${c.tipo}:${c.nombre.toLowerCase()}`))

  const porCrear = CATEGORIAS_SUGERIDAS.filter(
    (s) => !claves.has(`${s.tipo}:${s.nombre.toLowerCase()}`)
  ).map((s) => ({
    ...s,
    usuarioId: sesion.id,
    activa: true
  }))

  if (porCrear.length === 0) {
    return {
      mensaje: 'Ya tienes esas categorías sugeridas registradas.',
      creadas: 0
    }
  }

  const creadas = await CategoriaFinanza.bulkCreate(porCrear)
  return {
    mensaje: `¡Se cargaron ${creadas.length} categorías sugeridas!`,
    creadas: creadas.length,
    categorias: creadas
  }
})
