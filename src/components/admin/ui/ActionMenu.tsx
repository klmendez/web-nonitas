import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MoreHorizontal, type LucideIcon } from 'lucide-react'
import AdminDialog from '../AdminDialog'

export type Action = {
  label: string
  icon: LucideIcon
  danger?: boolean
  run?: () => void
  to?: string
  state?: unknown
  href?: string
}

/** Acciones secundarias: menú junto al botón en escritorio y hoja inferior en el celular. */
export default function ActionMenu({ label, actions }: { label: string; actions: (Action | false | null | undefined)[] }) {
  const navigate = useNavigate()
  const button = useRef<HTMLButtonElement>(null)
  const [position, setPosition] = useState<React.CSSProperties | null>(null)
  const available = actions.filter(action => Boolean(action)) as Action[]
  const open = () => {
    const box = button.current!.getBoundingClientRect()
    const height = available.length * 44 + 60
    const below = box.bottom + height < window.innerHeight
    setPosition({
      '--menu-right': Math.max(8, document.documentElement.clientWidth - box.right) + 'px',
      '--menu-top': (below ? box.bottom + 4 : Math.max(8, box.top - height)) + 'px',
    } as React.CSSProperties)
  }
  const choose = (action: Action) => {
    setPosition(null)
    if (action.to) navigate(action.to, { state: action.state })
    else if (action.href) window.open(action.href, '_blank', 'noopener')
    else action.run?.()
  }
  return <>
    <button ref={button} type="button" className="panel-icon" aria-haspopup="dialog" aria-expanded={Boolean(position)} aria-label={label} title="Más acciones" onClick={event => { event.stopPropagation(); open() }}>
      <MoreHorizontal size={20} aria-hidden />
    </button>
    {position && <AdminDialog title={label} variant="menu" close={() => setPosition(null)}>
      <div className="panel-menu-list" style={position}>
        <p className="panel-menu-title">{label}</p>
        {available.map(action => <button key={action.label} type="button" data-danger={action.danger || undefined} onClick={() => choose(action)}>
          <action.icon size={19} aria-hidden />{action.label}
        </button>)}
      </div>
    </AdminDialog>}
  </>
}
