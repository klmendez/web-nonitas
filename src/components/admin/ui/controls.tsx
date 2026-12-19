import { cloneElement, useId, type InputHTMLAttributes, type ReactElement, type ReactNode } from 'react'
import { Search, X, type LucideIcon } from 'lucide-react'
import AdminDialog from '../AdminDialog'

type ControlProps = { id?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }

/** Etiqueta, control, ayuda y error unidos para lectores de pantalla. */
export function Field({ label, hint, error, wide, children }: {
  label: string; hint?: ReactNode; error?: string | false; wide?: boolean; children: ReactElement<ControlProps>
}) {
  const id = useId()
  return <div className="panel-field" data-wide={wide || undefined}>
    <label htmlFor={id}>{label}</label>
    {cloneElement(children, {
      id,
      'aria-invalid': error ? true : undefined,
      'aria-describedby': error || hint ? id + '-nota' : undefined,
    })}
    {(error || hint) && <small id={id + '-nota'} data-error={error ? true : undefined}>{error || hint}</small>}
  </div>
}

export function SearchField({ label, value, change, ...input }: {
  label: string; value: string; change: (value: string) => void
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return <div className="panel-search">
    <Search size={18} aria-hidden />
    <input type="search" enterKeyHint="search" aria-label={label} placeholder={label + '…'} value={value} onChange={event => change(event.target.value)} {...input} />
    {value && <button type="button" aria-label="Borrar búsqueda" onClick={() => change('')}><X size={17} /></button>}
  </div>
}

export function Segmented<T extends string>({ label, options, value, change, variant = 'chips' }: {
  label: string
  options: readonly { id: T; label: string; count?: number; icon?: LucideIcon }[]
  value: T
  change: (value: T) => void
  variant?: 'chips' | 'switch' | 'tabs'
}) {
  return <div role="group" aria-label={label} className={'panel-' + variant} data-scroll-x>
    {options.map(({ id, label: text, count, icon: Icon }) => <button type="button" key={id} aria-pressed={value === id} onClick={() => change(id)}>
      {Icon && <Icon size={17} aria-hidden />}{text}{count !== undefined && <span>{count}</span>}
    </button>)}
  </div>
}

export function Badge({ tone = 'neutral', children }: { tone?: 'ok' | 'warn' | 'bad' | 'accent' | 'neutral'; children: ReactNode }) {
  return <span className="panel-badge" data-tone={tone}>{children}</span>
}

/** Hoja de formulario: lateral en escritorio y a pantalla completa en el celular, con acciones siempre visibles. */
export function FormSheet({ title, description, close, dirty, busy, error, submit, submitLabel, disabled, extra, wide, children }: {
  title: string
  description?: ReactNode
  close: () => void
  dirty?: boolean
  busy?: boolean
  error?: string
  submit?: () => void
  submitLabel?: string
  disabled?: boolean
  extra?: ReactNode
  wide?: boolean
  children: ReactNode
}) {
  return <AdminDialog title={title} variant="drawer" close={close} dirty={dirty} busy={busy}>
    <form className="panel-sheet" data-wide={wide || undefined} noValidate={false} onSubmit={event => { event.preventDefault(); if (!busy) submit?.() }}>
      <header>
        <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
        <button type="button" className="panel-icon" aria-label="Cerrar" disabled={busy} onClick={close}><X size={20} /></button>
      </header>
      <div className="panel-sheet-body">{children}</div>
      <footer>
        {error && <p role="alert">{error}</p>}
        {extra}
        <button type="button" className="panel-secondary" disabled={busy} onClick={close}>{submit ? 'Cancelar' : 'Cerrar'}</button>
        {submit && <button type="submit" className="panel-primary" disabled={busy || disabled}>{busy ? 'Guardando…' : submitLabel ?? 'Guardar'}</button>}
      </footer>
    </form>
  </AdminDialog>
}
