import {
  BarChart3, Boxes, Calendar, CirclePlus, ClipboardList, Home, Landmark, Package, Star, Tag, UserCog, Users, Utensils,
} from 'lucide-react'
import type { AdminSection } from './AdminLayout'

export const groups = [
  { label: 'Operación', items: [
    { id: 'inicio', label: 'Inicio', short: 'Inicio', icon: Home },
    { id: 'registrar-venta', label: 'Registrar venta', short: 'Vender', icon: CirclePlus },
    { id: 'pedidos', label: 'Pedidos', short: 'Pedidos', icon: ClipboardList },
    { id: 'mesas', label: 'Pedidos por mesas', short: 'Mesas', icon: Utensils },
    { id: 'breb', label: 'Avisos Bre-B', short: 'Bre-B', icon: Landmark },
  ] },
  { label: 'Catálogo', items: [
    { id: 'productos', label: 'Productos', short: 'Productos', icon: Package },
    { id: 'inventario', label: 'Inventario', short: 'Inventario', icon: Boxes },
    { id: 'promociones', label: 'Promociones', short: 'Promociones', icon: Tag },
  ] },
  { label: 'Clientes', items: [
    { id: 'clientes', label: 'Clientes', short: 'Clientes', icon: Users },
    { id: 'cumpleanos', label: 'Cumpleaños', short: 'Cumpleaños', icon: Calendar },
    { id: 'resenas', label: 'Reseñas', short: 'Reseñas', icon: Star },
  ] },
  { label: 'Negocio', items: [
    { id: 'estadisticas', label: 'Estadísticas', short: 'Estadísticas', icon: BarChart3 },
    { id: 'usuarios', label: 'Usuarios', short: 'Usuarios', icon: UserCog },
  ] },
] as const

export const dock: AdminSection[] = ['inicio', 'registrar-venta', 'pedidos', 'mesas', 'inventario']

/** El administrador encuentra las mesas dentro de Pedidos; los turnos solo tienen la sección de mesas. */
export function visibleGroups(allowed?: AdminSection[]) {
  return groups
    .map(({ label, items }) => ({ label, items: items.filter(({ id }) => allowed ? allowed.includes(id) : id !== 'mesas') }))
    .filter(group => group.items.length)
}

const known: AdminSection[] = [...groups.flatMap(group => group.items.map(item => item.id)), 'tomar-pedido']
export function sidebarSection(value: string | null): AdminSection {
  return known.find(section => section === value) ?? 'inicio'
}
