import { useEffect, useRef } from 'react'
import { CircleAlert, CircleCheck, X } from 'lucide-react'
import AdminDialog from '../AdminDialog'
import { dismiss, useFeedback } from './feedback'

/** Se monta una sola vez en la raíz del panel. */
export default function AdminFeedback() {
  const { question, notices } = useFeedback()
  const toasts = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Al reabrirse queda por encima de cualquier diálogo abierto.
    const element = toasts.current
    if (!element?.showPopover) return
    if (element.matches(':popover-open')) element.hidePopover()
    element.showPopover()
  }, [notices, question])
  return <>
    {question && <AdminDialog key={question.title} title={question.title} variant="center" close={() => question.resolve(false)}>
      <div className="panel-ask">
        <h2>{question.title}</h2>
        {question.text && <p>{question.text}</p>}
        <div className="panel-ask-actions">
          <button type="button" className="panel-secondary" onClick={() => question.resolve(false)}>{question.cancel ?? 'Cancelar'}</button>
          <button type="button" className={question.danger ? 'panel-danger' : 'panel-primary'} onClick={() => question.resolve(true)}>{question.action ?? 'Continuar'}</button>
        </div>
      </div>
    </AdminDialog>}
    <div ref={toasts} popover="manual" className="panel-toasts" role="status">
      {notices.map(({ id, text, kind }) => <p key={id} className="panel-toast" data-kind={kind}>
        {kind === 'ok' ? <CircleCheck size={20} aria-hidden /> : <CircleAlert size={20} aria-hidden />}
        <span>{text}</span>
        <button type="button" className="panel-icon" aria-label="Cerrar aviso" onClick={() => dismiss(id)}><X size={18} /></button>
      </p>)}
    </div>
  </>
}
