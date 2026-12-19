import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight, CircleAlert, Inbox, SearchX } from 'lucide-react'

export function Skeleton({ label = 'Cargando', rows = 6 }: { label?: string; rows?: number }) {
  return <div className="panel-skeleton" role="status">
    <span className="sr-only">{label}…</span>
    {Array.from({ length: rows }, (_, index) => <i key={index} />)}
  </div>
}

export function EmptyState({ children, reset, action }: { children: ReactNode; reset?: () => void; action?: ReactNode }) {
  const Icon = reset ? SearchX : Inbox
  return <div className="panel-empty">
    <Icon aria-hidden size={28} strokeWidth={1.6} />
    <p role="status">{children}</p>
    {reset && <button type="button" className="panel-secondary" onClick={reset}>Limpiar filtros</button>}
    {action}
  </div>
}

export function ErrorState({ children, retry }: { children: ReactNode; retry?: () => void }) {
  return <div className="panel-empty" data-error role="alert">
    <CircleAlert aria-hidden size={28} strokeWidth={1.6} />
    <p>{children}</p>
    {retry && <button type="button" className="panel-secondary" onClick={retry}>Reintentar</button>}
  </div>
}

export const SectionFailed = () => <div className="panel-failed">
  <ErrorState retry={() => window.location.reload()}>No se pudo abrir esta sección. Comprueba la conexión y vuelve a intentarlo.</ErrorState>
</div>

export function Pagination({ total, page, size, change }: {
  total: number; page: number; size: number; change: (page: number) => void
}) {
  const pages = Math.max(1, Math.ceil(total / size))
  if (!total) return null
  return <nav aria-label="Paginación" className="panel-pages">
    <span role="status">{(page - 1) * size + 1}–{Math.min(page * size, total)} de {total}</span>
    {pages > 1 && <div>
      <button type="button" className="panel-icon" aria-label="Página anterior" disabled={page <= 1} onClick={() => change(page - 1)}><ChevronLeft size={20} /></button>
      <span>Página {page} de {pages}</span>
      <button type="button" className="panel-icon" aria-label="Página siguiente" disabled={page >= pages} onClick={() => change(page + 1)}><ChevronRight size={20} /></button>
    </div>}
  </nav>
}
