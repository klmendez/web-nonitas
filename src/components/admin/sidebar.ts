import {
  Landmark,
  BarChart3,
  Boxes,
  Calendar,
  Home,
  Package,
  PlusCircle,
  Star,
  Tag,
  UserPlus,
  Users,
  Utensils,
} from 'lucide-react'
import type { AdminSection } from './AdminLayout'

export const sections = [
  { id: 'inicio', label: 'Inicio', icon: Home },
  { id: 'registrar-venta', label: 'Registrar venta', icon: PlusCircle },
  { id: 'tomar-pedido', label: 'Tomar pedido', icon: PlusCircle },
  { id: 'mesas', label: 'Pedidos por mesas', icon: Utensils },
  { id: 'breb', label: 'Avisos Bre-B', icon: Landmark },
  { id: 'usuarios', label: 'Usuarios', icon: UserPlus },
  { id: 'clientes', label: 'Clientes', icon: Users },
  { id: 'cumpleanos', label: 'Cumpleaños', icon: Calendar },
  { id: 'productos', label: 'Productos', icon: Package },
  { id: 'inventario', label: 'Inventario', icon: Boxes },
  { id: 'promociones', label: 'Promociones', icon: Tag },
  { id: 'resenas', label: 'Reseñas', icon: Star },
  { id: 'estadisticas', label: 'Estadísticas', icon: BarChart3 },
] as const

export function sidebarSection(value: string | null): AdminSection {
  return value === 'pedidos'
    ? value
    : (sections.find((section) => section.id === value)?.id ?? 'inicio')
}
