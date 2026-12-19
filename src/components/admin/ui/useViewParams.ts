import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

/** Guarda los filtros en la dirección: se conservan al recargar y al volver de un detalle. */
export function useViewParams() {
  const [params, setParams] = useSearchParams()
  const set = useCallback((changes: Record<string, string | null | undefined>) => {
    setParams(current => {
      const next = new URLSearchParams(current)
      for (const [name, value] of Object.entries(changes)) {
        if (value) next.set(name, value)
        else next.delete(name)
      }
      return next
    }, { replace: true })
  }, [setParams])
  return { get: (name: string) => params.get(name) ?? '', set }
}

/** Texto de búsqueda inmediato en pantalla; la dirección se actualiza al dejar de escribir. */
export function useSearchParam(name = 'buscar') {
  const { get, set } = useViewParams()
  const saved = get(name)
  const [text, setText] = useState(saved)
  useEffect(() => {
    if (text.trim() === saved) return
    const timer = window.setTimeout(() => set({ [name]: text.trim() || null, pagina: null }), 250)
    return () => window.clearTimeout(timer)
  }, [name, saved, set, text])
  return [text, setText] as const
}
