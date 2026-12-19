import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { TableLayout } from '../lib/tablePlaces'

export function useTableLayout() {
  const [layout, setLayout] = useState<TableLayout | null>(null)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    if (!supabase) {
      setError('Sin conexión con Supabase.')
      return
    }
    const { data, error } = await supabase.rpc('nonitas_table_layout')
    if (error) setError('No se pudo cargar la configuración de mesas y barras.')
    else {
      setLayout(data as TableLayout)
      setError('')
    }
  }, [])

  useEffect(() => {
    const refresh = () => { void reload() }
    refresh()
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [reload])

  return { layout, setLayout, error, reload }
}
