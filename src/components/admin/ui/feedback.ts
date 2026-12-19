import { useSyncExternalStore } from 'react'

/** Confirmaciones y avisos del panel, en lugar de confirm() y alert() del navegador. */
export type Question = {
  title: string
  text?: string
  action?: string
  cancel?: string
  danger?: boolean
}
export type Notice = { id: number; text: string; kind: 'ok' | 'error' }
type Pending = Question & { resolve: (accepted: boolean) => void }
type State = { question: Pending | null; notices: Notice[] }

let state: State = { question: null, notices: [] }
let nextId = 0
const listeners = new Set<() => void>()
function update(next: Partial<State>) {
  state = { ...state, ...next }
  listeners.forEach(listener => listener())
}

export function ask(question: Question): Promise<boolean> {
  state.question?.resolve(false)
  return new Promise(resolve => update({
    question: { ...question, resolve: accepted => { update({ question: null }); resolve(accepted) } },
  }))
}

export function dismiss(id: number) {
  update({ notices: state.notices.filter(notice => notice.id !== id) })
}

export function notify(text: string, kind: Notice['kind'] = 'ok') {
  const id = ++nextId
  update({ notices: [...state.notices.slice(-2), { id, text, kind }] })
  window.setTimeout(() => dismiss(id), kind === 'error' ? 9000 : 4500)
}

export function useFeedback() {
  return useSyncExternalStore(listener => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }, () => state)
}
