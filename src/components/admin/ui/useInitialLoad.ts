import { useEffect } from 'react'

/** Primera carga de una sección; se descarta si la persona sale antes de que empiece. */
export function useInitialLoad(load: () => Promise<void>) {
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])
}
