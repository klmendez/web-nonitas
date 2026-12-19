import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { Field, FormSheet } from './ui/controls'
import { notify } from './ui/feedback'

const messages: Record<string, string> = {
  same_password: 'Esa ya es tu contraseña. Escribe una diferente.',
  weak_password: 'Es demasiado fácil de adivinar. Usa una más larga.',
  reauthentication_needed: 'Por seguridad, cierra sesión, vuelve a entrar e inténtalo de nuevo.',
}

/** Cambia la contraseña de la cuenta con la que se inició sesión. */
export default function ChangePassword({ close }: { close: () => void }) {
  const [password, setPassword] = useState('')
  const [repeated, setRepeated] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = async () => {
    if (password !== repeated) return setError('Las dos contraseñas no son iguales.')
    setBusy(true)
    setError('')
    const { error: failure } = await supabase!.auth.updateUser({ password })
    setBusy(false)
    if (failure) return setError(messages[failure.code ?? ''] ?? 'No pudimos cambiarla. Revisa la conexión e inténtalo de nuevo.')
    notify('Contraseña cambiada. Úsala la próxima vez que entres.')
    close()
  }

  return <FormSheet title="Cambiar contraseña" close={close} dirty={Boolean(password || repeated)} busy={busy} error={error} submit={() => void save()} submitLabel="Cambiar contraseña">
    <Field label="Contraseña nueva" hint="Mínimo 8 caracteres. Tres palabras sencillas y un número se recuerdan fácil." wide>
      <input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={event => setPassword(event.target.value)} />
    </Field>
    <Field label="Repite la contraseña" wide>
      <input type="password" autoComplete="new-password" required minLength={8} value={repeated} onChange={event => setRepeated(event.target.value)} />
    </Field>
  </FormSheet>
}
