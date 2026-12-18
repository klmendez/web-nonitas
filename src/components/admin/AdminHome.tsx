import { BarChart3, Boxes, CalendarDays, ChevronRight, ClipboardList, Landmark, PlusCircle, Star, Tag, Users, UserPlus, BookOpen } from "lucide-react";
import type { AdminSection } from "./AdminLayout";
import WelcomeBanner from './WelcomeBanner';

type Shortcut = { id: AdminSection; title: string; icon: typeof Boxes; description?: string };
const daily: Shortcut[] = [
  { id: "registrar-venta", title: "Registrar venta", icon: PlusCircle, description: "Agrega postres y registra el cobro." },
  { id: "pedidos", title: "Pedidos", icon: ClipboardList, description: "Revisa pedidos web, para llevar y en el local." },
  { id: "inventario", title: "Inventario", icon: Boxes, description: "Consulta existencias y registra entradas." },
];
const management: Shortcut[] = [
  { id: "productos", title: "Productos", icon: BookOpen },
  { id: "clientes", title: "Clientes", icon: Users },
  { id: "cumpleanos", title: "Cumpleaños", icon: CalendarDays },
  { id: "promociones", title: "Promociones", icon: Tag },
  { id: "estadisticas", title: "Estadísticas", icon: BarChart3 },
  { id: "usuarios", title: "Usuarios", icon: UserPlus },
  { id: "resenas", title: "Reseñas", icon: Star },
  { id: "breb", title: "Avisos Bre-B", icon: Landmark },
];

export default function AdminHome({ onNavigate }: { onNavigate: (section: AdminSection) => void }) {
  const shortcut = ({ id, title, icon: Icon }: Shortcut) => <button key={id} type="button" onClick={() => onNavigate(id)} className="home-shortcut group"><span className="home-shortcut-icon"><Icon size={35} strokeWidth={1.8} /></span><span>{title}</span></button>;
  return <div className="cash-home admin-home">
    <WelcomeBanner title="Nonitas Panda" description="Ventas, pedidos y carta" />
    <nav className="cash-actions" aria-label="Operación diaria">{daily.map(({ id, title, description, icon: Icon }) => <button key={id} type="button" onClick={() => onNavigate(id)}><Icon className="cash-action-icon" aria-hidden="true"/><strong>{title}</strong><span>{description}</span><ChevronRight className="cash-arrow" aria-hidden="true"/></button>)}</nav>
    <section className="home-shortcut-section"><h3>Gestión de la tienda</h3><div className="home-shortcuts home-shortcuts-management">{management.map(shortcut)}</div></section>
  </div>;
}
