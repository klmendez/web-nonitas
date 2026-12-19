import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { TableLayout } from '../../lib/tablePlaces'
import { Field, FormSheet } from './ui/controls'
import { notify } from './ui/feedback'

export default function TableLayoutForm({ layout, onSaved, close }: {
  layout: TableLayout
  onSaved: (layout: TableLayout) => void
  close: () => void
}) {
  const [tables, setTables] = useState(String(layout.tables))
  const [bars, setBars] = useState(String(layout.bars))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    if (!supabase || saving) return
    setSaving(true)
    setError('')
    try {
      const result = await supabase.rpc('save_nonitas_table_layout', { p_tables: Number(tables), p_bars: Number(bars) })
      if (result.error) { setError(result.error.message); return }
      onSaved(result.data as TableLayout)
      notify('Mesas y barras actualizadas.')
      close()
    } catch {
      setError('No se pudo guardar la configuración. Intenta de nuevo.')
    } finally { setSaving(false) }
  }
  const number = (value: string, change: (value: string) => void) =>
    <input type="number" inputMode="numeric" min="0" max="99" step="1" required value={value} onChange={event => change(event.target.value)} />

  return <FormSheet title="Mesas y barras" description="Las cuentas abiertas siguen visibles hasta que se cierren." close={close} busy={saving} error={error} submit={() => void save()}>
    <div className="panel-fields">
      <Field label="Número de mesas" hint="Usa 0 si no hay mesas.">{number(tables, setTables)}</Field>
      <Field label="Número de barras" hint="Usa 0 si no hay barras.">{number(bars, setBars)}</Field>
    </div>
  </FormSheet>
}
