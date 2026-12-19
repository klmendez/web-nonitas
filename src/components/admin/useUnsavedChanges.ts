import { useEffect } from 'react'
import { ask } from './ui/feedback'

export const discardChanges = () => ask({
  title: '¿Descartar los cambios?',
  text: 'Hay información sin guardar y se perderá.',
  action: 'Descartar',
  cancel: 'Seguir editando',
  danger: true,
})

const pending = new Set<symbol>()
export const hasUnsavedChanges = () => pending.size > 0
export async function canLeave() {
  return !pending.size || discardChanges()
}

export function useUnsavedChanges(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return
    const key = Symbol()
    pending.add(key)
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      pending.delete(key)
      window.removeEventListener('beforeunload', warn)
    }
  }, [dirty])
}
