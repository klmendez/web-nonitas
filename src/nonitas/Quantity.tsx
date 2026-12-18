import { Minus, Plus, Trash2 } from 'lucide-react'
import { MAX_QUANTITY } from './cart'

type Props = {
  name: string
  value: number
  removable?: boolean
  onChange: (delta: number) => void
}
export default function Quantity({ name, value, removable, onChange }: Props) {
  const removing = value === 1 && removable
  return (
    <div className="quantity">
      <button
        type="button"
        onClick={() => onChange(-1)}
        disabled={value === 1 && !removable}
        aria-label={
          removing ? `Eliminar ${name}` : `Quitar una unidad de ${name}`
        }
      >
        {removing ? <Trash2 /> : <Minus />}
      </button>
      <b aria-live="polite">{value}</b>
      <button
        type="button"
        onClick={() => onChange(1)}
        disabled={value === MAX_QUANTITY}
        aria-label={`Agregar una unidad de ${name}`}
      >
        <Plus />
      </button>
    </div>
  )
}
