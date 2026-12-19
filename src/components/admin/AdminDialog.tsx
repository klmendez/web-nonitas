import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useUnsavedChanges } from './useUnsavedChanges'

type Props = {
  title: string
  close: () => void
  busy?: boolean
  dirty?: boolean
  variant?: 'drawer' | 'center' | 'menu'
  children: ReactNode
}

export default function AdminDialog({ title, close, busy, dirty, variant = 'center', children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useUnsavedChanges(Boolean(dirty || busy))
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-label={title} className={'panel-dialog panel-' + variant}
    onCancel={event => { event.preventDefault(); if (!busy) close() }}
    onClick={event => {
      event.stopPropagation()
      if (!busy && event.target === event.currentTarget) close()
    }}>
    {children}
  </dialog>
}
