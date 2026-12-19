import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

type Entry = { id: number; event: string; actor: string; created_at: string }

export default function OrderActivity({ orderId, revision }: { orderId: string; revision: number }) {
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void supabase?.from('order_activity').select('id,event,actor,created_at').eq('order_id', orderId).order('id').then(result => {
      if (!active) return
      setEntries(result.data ?? [])
      setError(result.error?.message ?? '')
    })
    return () => { active = false }
  }, [orderId, revision])
  if (error) return <p role="alert" className="panel-alert" data-kind="error">{error}</p>
  if (!entries) return <p role="status" className="panel-note">Cargando historial…</p>
  if (!entries.length) return <p className="panel-note">Sin actividad registrada.</p>
  return <ol className="panel-list">{entries.map(entry => <li key={entry.id}><div>{entry.event}
    <small>{entry.actor} · {new Date(entry.created_at).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'medium', timeStyle: 'short' })}</small></div></li>)}</ol>
}
