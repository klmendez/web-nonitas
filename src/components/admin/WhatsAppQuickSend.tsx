import { useState } from 'react'
import { FaWhatsapp } from 'react-icons/fa'
import type { QuickMessage } from '../../lib/whatsappTemplates'
import AdminDialog from './AdminDialog'

type Props = { phone: string; templates: QuickMessage[] }

export function WhatsAppDialog({ phone, templates, close }: Props & { close: () => void }) {
  const [custom, setCustom] = useState('')
  const send = (message: string) => {
    window.open(`https://api.whatsapp.com/send?phone=57${phone.replace(/\D/g, '')}&text=${encodeURIComponent(message)}`, '_blank')
    close()
  }
  return <AdminDialog title="Mensajes de WhatsApp" variant="center" close={close}>
    <form className="panel-ask panel-messages" onSubmit={event => { event.preventDefault(); if (custom.trim()) send(custom.trim()) }}>
      <h2>Enviar WhatsApp</h2>
      <p>Se abrirá la conversación con {phone}.</p>
      <div>{templates.map(template => <button key={template.label} type="button" onClick={() => send(template.message)}>{template.label}</button>)}</div>
      <label>Mensaje personalizado<textarea rows={3} value={custom} onChange={event => setCustom(event.target.value)} /></label>
      <div className="panel-ask-actions">
        <button type="button" className="panel-secondary" onClick={close}>Cancelar</button>
        <button type="submit" className="panel-primary" disabled={!custom.trim()}>Enviar mensaje</button>
      </div>
    </form>
  </AdminDialog>
}

export default function WhatsAppQuickSend({ phone, templates }: Props) {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" className="panel-icon panel-whatsapp" onClick={event => { event.stopPropagation(); setOpen(true) }}
      aria-haspopup="dialog" aria-label={'Enviar WhatsApp a ' + phone} title="Enviar WhatsApp">
      <FaWhatsapp size={19} aria-hidden />
    </button>
    {open && <WhatsAppDialog phone={phone} templates={templates} close={() => setOpen(false)} />}
  </>
}
