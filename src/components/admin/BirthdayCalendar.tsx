import { useMemo, useState } from 'react'
import { Cake, ChevronLeft, ChevronRight } from 'lucide-react'
import { daysUntilNextBirthday, formatBirthdayLabel, monthName } from '../../lib/birthday'
import { buildClientQuickMessages } from '../../lib/whatsappTemplates'
import type { FirestoreClient } from '../../services/clientService'
import { EmptyState } from './AdminState'
import { Badge } from './ui/controls'
import WhatsAppQuickSend from './WhatsAppQuickSend'

const weekdays = [['L', 'lunes'], ['M', 'martes'], ['X', 'miércoles'], ['J', 'jueves'], ['V', 'viernes'], ['S', 'sábado'], ['D', 'domingo']]
const pad = (value: number) => String(value).padStart(2, '0')

function ClientRow({ client, detail }: { client: FirestoreClient; detail: React.ReactNode }) {
  return <li><div><strong>{client.nombres}</strong><small>{client.celular}</small></div>{detail}<WhatsAppQuickSend phone={client.celular} templates={buildClientQuickMessages(client)} /></li>
}

export default function BirthdayCalendar({ clients }: { clients: FirestoreClient[] }) {
  const today = new Date()
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [selected, setSelected] = useState('')
  const people = useMemo(() => clients.filter(client => client.fechaNacimiento)
    .map(client => ({ client, key: client.fechaNacimiento!.slice(-5), days: daysUntilNextBirthday(client.fechaNacimiento!.slice(-5)) }))
    .sort((a, b) => a.days - b.days), [clients])
  const move = (next: Date) => { setMonth(next); setSelected('') }
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const blanks = (month.getDay() + 6) % 7
  const shown = selected ? people.filter(person => person.key === selected) : people.slice(0, 15)

  if (!people.length) return <EmptyState>Ningún cliente tiene fecha de cumpleaños guardada. Agrégala al editar su ficha en Clientes.</EmptyState>
  return <div className="birthdays">
    <section className="panel-card" aria-labelledby="birthdays-month">
      <div className="panel-toolbar mb-2">
        <h2 id="birthdays-month" className="panel-title panel-grow first-letter:uppercase" aria-live="polite">{monthName(month.getMonth() + 1)} {month.getFullYear()}</h2>
        <button type="button" className="panel-text" onClick={() => move(new Date(today.getFullYear(), today.getMonth(), 1))}>Hoy</button>
        <button type="button" className="panel-icon" aria-label="Mes anterior" onClick={() => move(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={20} /></button>
        <button type="button" className="panel-icon" aria-label="Mes siguiente" onClick={() => move(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={20} /></button>
      </div>
      <div className="birthdays-month">
        {weekdays.map(([short, name]) => <span key={name}><abbr className="no-underline" title={name}>{short}</abbr></span>)}
        {Array.from({ length: blanks }, (_, index) => <p key={'b' + index} />)}
        {Array.from({ length: days }, (_, index) => {
          const key = `${pad(month.getMonth() + 1)}-${pad(index + 1)}`
          const count = people.filter(person => person.key === key).length
          const current = month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth() && index + 1 === today.getDate() ? 'date' as const : undefined
          return count ? <button key={key} type="button" aria-current={current} aria-pressed={selected === key} aria-label={`${formatBirthdayLabel(key)}: ${count} ${count === 1 ? 'cumpleaños' : 'cumpleaños'}`} onClick={() => setSelected(selected === key ? '' : key)}>{index + 1}<Cake size={13} aria-hidden /></button>
            : <p key={key} aria-current={current}>{index + 1}</p>
        })}
      </div>
    </section>
    <section className="panel-card" aria-labelledby="birthdays-list">
      <div className="panel-toolbar"><h2 id="birthdays-list" className="panel-title panel-grow">{selected ? 'Cumpleaños del ' + formatBirthdayLabel(selected) : 'Próximos cumpleaños'}</h2>
        {selected && <button type="button" className="panel-text" onClick={() => setSelected('')}>Ver próximos</button>}</div>
      <ul className="panel-list">{shown.map(({ client, key, days: left }) => <ClientRow key={client.celular} client={client}
        detail={left === 0 ? <Badge tone="accent">¡Hoy!</Badge> : <span className="panel-note text-right">{formatBirthdayLabel(key)}<br />{left === 1 ? 'Mañana' : `En ${left} días`}</span>} />)}</ul>
    </section>
  </div>
}
