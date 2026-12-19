import { useCallback, useState } from 'react'
import { KeyRound, UserPlus } from 'lucide-react'
import { sitePath } from '../../lib/sitePath'
import { supabase } from '../../lib/supabase'
import { EmptyState, ErrorState, Skeleton } from './AdminState'
import { Badge, Field, FormSheet, Segmented } from './ui/controls'
import { notify } from './ui/feedback'
import { discardChanges } from './useUnsavedChanges'
import { useInitialLoad } from './ui/useInitialLoad'

type StaffAccount = { email: string; role: string; active: boolean; account_exists: boolean }
const roles: Record<string, string> = { caja: 'Caja', manana: 'Turno de la mañana', tarde: 'Turno de la tarde' }
const messageOf = (cause: unknown) => (cause as { message?: string } | null)?.message || 'No se pudo completar la operación.'

export default function StaffInvite() {
  const [accounts, setAccounts] = useState<StaffAccount[] | null>(null)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [reset, setReset] = useState('')
  const load = useCallback(async () => {
    const result = await supabase!.rpc('list_staff_accounts')
    if (result.error) return setError(result.error.message)
    setAccounts(result.data ?? [])
    setError('')
  }, [])
  useInitialLoad(load)
  if (!accounts) return error ? <ErrorState retry={() => void load()}>{error}</ErrorState> : <Skeleton label="Cargando usuarios" rows={4} />
  const create = <button type="button" className="panel-primary" onClick={() => setCreating(true)}><UserPlus size={18} aria-hidden />Nuevo usuario</button>
  return <div className="panel-stack">
    <div className="panel-toolbar"><p className="panel-note panel-grow">Personal de caja y turnos que puede entrar al panel.</p>{create}</div>
    {error && <p role="alert" className="panel-alert" data-kind="error">{error}</p>}
    {!accounts.length ? <EmptyState>No hay usuarios de personal registrados.</EmptyState> : <div className="panel-data"><table>
      <thead><tr><th>Usuario</th><th>Acceso</th><th>Estado</th><th><span className="sr-only">Acciones</span></th></tr></thead>
      <tbody>{accounts.map(account => <tr key={account.email}>
        <td data-cell="title">{account.email}</td>
        <td data-cell="meta">{roles[account.role] ?? account.role}</td>
        <td data-cell="status"><Badge tone={!account.active ? 'neutral' : account.account_exists ? 'ok' : 'warn'}>{!account.active ? 'Inactivo' : account.account_exists ? 'Activo' : 'Cuenta pendiente'}</Badge></td>
        <td data-cell="actions">{account.active && account.account_exists && <button type="button" className="panel-icon" title="Cambiar contraseña" aria-label={'Cambiar contraseña de ' + account.email} onClick={() => setReset(account.email)}><KeyRound size={18} /></button>}</td>
      </tr>)}</tbody>
    </table></div>}
    {creating && <AccountForm close={() => setCreating(false)} saved={async text => { setCreating(false); notify(text); await load() }} />}
    {reset && <PasswordForm email={reset} close={() => setReset('')} />}
  </div>
}

function AccountForm({ close, saved }: { close: () => void; saved: (text: string) => Promise<void> }) {
  const [byLink, setByLink] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('caja')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dirty = Boolean(email || password)
  const cancel = async () => { if (!busy && (!dirty || await discardChanges())) close() }
  const save = async () => {
    setBusy(true)
    setError('')
    const address = email.trim().toLowerCase()
    try {
      if (byLink) {
        const access = await supabase!.rpc('authorize_staff_email', { p_email: address, p_role: role })
        if (access.error) throw access.error
        const link = await supabase!.auth.signInWithOtp({ email: address, options: { shouldCreateUser: true, emailRedirectTo: window.location.origin + sitePath('admin/') } })
        if (link.error) throw new Error('Correo autorizado. Falló el envío del enlace: ' + link.error.message)
        await saved('Enlace de acceso enviado a ' + address)
      } else {
        const result = await supabase!.rpc('create_staff_login', { p_email: address, p_password: password, p_role: role })
        if (result.error) throw result.error
        await saved('Usuario creado. Ya puede entrar con ' + address + '.')
      }
    } catch (cause) {
      setError(messageOf(cause))
      setBusy(false)
    }
  }
  return <FormSheet title="Nuevo usuario" close={() => void cancel()} dirty={dirty} busy={busy} error={error} submit={() => void save()} submitLabel={byLink ? 'Autorizar y enviar enlace' : 'Crear usuario'}>
    <Segmented variant="switch" label="Tipo de acceso" value={byLink ? 'enlace' : 'clave'} change={value => { setByLink(value === 'enlace'); setPassword('') }} options={[{ id: 'clave', label: 'Con contraseña' }, { id: 'enlace', label: 'Enlace por correo' }]} />
    <div className="panel-fields">
      <Field label="Correo electrónico" wide hint="Será su usuario para entrar."><input required type="email" autoComplete="off" value={email} onChange={event => setEmail(event.target.value)} /></Field>
      {!byLink && <Field label="Contraseña" hint="Mínimo 8 caracteres."><input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} /></Field>}
      <Field label="Puesto"><select value={role} onChange={event => setRole(event.target.value)}>{Object.entries(roles).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></Field>
    </div>
  </FormSheet>
}

function PasswordForm({ email, close }: { email: string; close: () => void }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const cancel = async () => { if (!busy && (!password || await discardChanges())) close() }
  const save = async () => {
    setBusy(true)
    setError('')
    const result = await supabase!.rpc('reset_staff_password', { p_email: email, p_password: password })
    if (result.error) {
      setError(result.error.message)
      setBusy(false)
      return
    }
    notify('Contraseña actualizada para ' + email)
    close()
  }
  return <FormSheet title="Cambiar contraseña" description={email} close={() => void cancel()} dirty={Boolean(password)} busy={busy} error={error} submit={() => void save()} submitLabel="Guardar contraseña">
    <Field label="Nueva contraseña" hint="Mínimo 8 caracteres."><input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} /></Field>
  </FormSheet>
}
