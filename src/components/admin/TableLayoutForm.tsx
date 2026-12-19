import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import type { TableLayout } from '../../lib/tablePlaces'

export default function TableLayoutForm({ layout, onSaved }: {
  layout: TableLayout
  onSaved: (layout: TableLayout) => void
}) {
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || saving) return
    const fields = new FormData(event.currentTarget)
    setSaving(true)
    setMessage('')
    try {
      const { data, error } = await supabase.rpc('save_nonitas_table_layout', {
        p_tables: Number(fields.get('tables')),
        p_bars: Number(fields.get('bars')),
      })
      if (error) setMessage(error.message)
      else {
        onSaved(data as TableLayout)
        setMessage('Mesas y barras actualizadas.')
      }
    } catch {
      setMessage('No se pudo guardar la configuración. Intenta de nuevo.')
    } finally { setSaving(false) }
  }

  return <details className="table-layout-settings">
    <summary>Configurar mesas y barras</summary>
    <form className="table-layout-form" onSubmit={save} key={`${layout.tables}-${layout.bars}`}>
      <label>Número de mesas <input name="tables" type="number" min="0" max="99" step="1" required defaultValue={layout.tables} /></label>
      <label>Número de barras <input name="bars" type="number" min="0" max="99" step="1" required defaultValue={layout.bars} /></label>
      <button className="co-detail-button primary" disabled={saving}>{saving ? 'Guardando…' : 'Guardar configuración'}</button>
    </form>
    <p>Usa 0 si no hay mesas o barras. Las cuentas abiertas siguen visibles hasta que se cierren.</p>
    {message && <p role="status">{message}</p>}
  </details>
}
