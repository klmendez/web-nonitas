import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { Field } from './ui/controls'

export default function SupabaseAdminAccess({ onConnected }: { onConnected: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function signIn(event: FormEvent) {
    event.preventDefault()
    if (!supabase || busy) return
    setBusy(true)
    setError('')
    const result = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (result.error) return setError('No se pudo iniciar sesión. Revisa el correo y la contraseña de administración.')
    setPassword('')
    onConnected()
  }

  return <details className="panel-card panel-details"><summary>Volver a iniciar sesión</summary>
    <form onSubmit={signIn} className="panel-stack">
      <p className="panel-note">Si la sesión caducó, entra con tu cuenta de administración para ver los datos privados.</p>
      <div className="panel-fields">
        <Field label="Correo"><input type="email" required autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} /></Field>
        <Field label="Contraseña"><input type="password" required autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} /></Field>
      </div>
      {error && <p role="alert" className="panel-alert" data-kind="error">{error}</p>}
      <button className="panel-primary justify-self-start" disabled={busy}>{busy ? 'Conectando…' : 'Conectar'}</button>
    </form>
  </details>
}
