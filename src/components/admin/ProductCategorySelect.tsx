import type { SelectHTMLAttributes } from 'react'
import { categories } from '../../nonitas/menu'

type Props = { value: string; onChange: (value: string) => void; existing?: string[] } & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'>
const unset = (value: string) => value.toLowerCase() === 'por configurar'

export default function ProductCategorySelect({ value, onChange, existing = [], ...select }: Props) {
  const options = [...new Set([...categories, 'Otros', ...existing, value].filter(name => name && !unset(name)))].sort((a, b) => a.localeCompare(b, 'es'))
  return <select required {...select} value={unset(value) ? '' : value} onChange={event => onChange(event.target.value)}>
    <option value="">Selecciona una categoría</option>{options.map(option => <option key={option} value={option}>{option}</option>)}
  </select>
}
