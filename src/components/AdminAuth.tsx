import { lazy, Suspense, useState, useEffect } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { User } from '@supabase/supabase-js';
import { sitePath } from '../lib/sitePath';
import { Skeleton } from './admin/AdminState';
import AkoraCredit from './AkoraCredit';

const StaffDashboard = lazy(() => import('./admin/StaffDashboard'));

interface AdminAuthProps {
  children: React.ReactNode;
}

export default function AdminAuth({ children }: AdminAuthProps) {
  const [user, setUser] = useState<User | null>(null);
  const [cashier, setCashier] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [sendingLink, setSendingLink] = useState(false);
  const [signingIn, setSigningIn] = useState(false)
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!supabase) {
      setError('Falta configurar la conexión a Supabase de Nonitas Panda.');
      setLoading(false);
      return;
    }

    let active = true;
    let requestId = 0;
    const validate = async (current: User | null) => {
      const id = ++requestId;
      if (!current) { if (active) { setUser(null); setLoading(false); } return; }
      if (active) setLoading(true);
      const { data: allowed, error: checkError } = await supabase!.rpc('is_avena_staff');
      if (!active || id !== requestId) return;
      if (checkError || !allowed) { setUser(null); setError('Esta cuenta no está habilitada para administrar Nonitas Panda.'); }
      else { const { data: admin } = await supabase!.rpc('is_la_tuba_admin'); if (!active || id !== requestId) return; const role = admin ? null : await supabase!.rpc('avena_staff_role'); if (!active || id !== requestId) return; setCashier(role?.data === 'caja'); setIsAdmin(Boolean(admin)); setUser(current); setError(''); }
      setLoading(false);
    };
    void supabase.auth.getSession().then(({ data }) => validate(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => { window.setTimeout(() => { if (active) void validate(session?.user ?? null); }, 0); });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!supabase) {
      setError('Supabase no está disponible.');
      return;
    }

    if (signingIn) return
    setSigningIn(true)
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      const { data: allowed, error: checkError } = await supabase.rpc('is_avena_staff');
      if (checkError || !allowed) {
        await supabase.auth.signOut();
        setError('Esta cuenta no está habilitada para administrar Nonitas Panda.');
      }
    } catch (err: unknown) {
      console.error('Login error:', err);
      const code = typeof err === 'object' && err && 'code' in err ? String(err.code) : '';
      const detail = err instanceof Error ? err.message : 'Desconocido';
      if (code === 'auth/user-not-found' || code === 'auth/wrong-password') {
        setError('Correo o contraseña incorrectos');
      } else if (code === 'auth/too-many-requests') {
        setError('Demasiados intentos. Inténtalo más tarde.');
      } else {
        setError('Error al iniciar sesión: ' + detail);
      }
      setPassword('');
    } finally { setSigningIn(false) }
  };

  const sendAccessLink = async () => {
    if (!supabase || sendingLink) return;
    if (!email.trim()) { setError('Escribe tu correo de administrador.'); return; }
    setSendingLink(true); setError(''); setNotice('');
    const { error: linkError } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}${sitePath('admin/')}` } });
    if (linkError) setError('No se pudo enviar el enlace. Comprueba el correo o consulta al administrador de Supabase.');
    else setNotice('Si el correo tiene una cuenta en Supabase, revisa tu bandeja de entrada para iniciar sesión.');
    setSendingLink(false);
  };

  if (loading) return <div className="nonitas-login" role="status"><p>Preparando el acceso a Nonitas Panda…</p></div>;

  if (!user) return <main className="nonitas-login">
    <div className="nonitas-login-card">
      <header>
        <img src={sitePath('nonitas/logo.webp')} alt="" />
        <h1>Panel de administración</h1>
        <p className="panel-note">Acceso para el equipo de Nonitas Panda</p>
      </header>
      <form onSubmit={handleLogin}>
        <div className="panel-field">
          <label htmlFor="login-email">Correo electrónico</label>
          <input id="login-email" type="email" inputMode="email" required autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} />
        </div>
        <div className="panel-field">
          <label htmlFor="login-password">Contraseña</label>
          <div className="panel-password">
            <input id="login-password" type={showPassword ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} />
            <button type="button" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={20} /> : <Eye size={20} />}</button>
          </div>
        </div>
        {error && <p role="alert" className="panel-alert" data-kind="error">{error}</p>}
        {notice && <p role="status" className="panel-alert">{notice}</p>}
        <button type="submit" className="panel-primary" disabled={signingIn}>{signingIn ? 'Verificando…' : 'Entrar'}</button>
        <p className="panel-divider">o</p>
        <button type="button" className="panel-secondary" disabled={sendingLink} onClick={() => void sendAccessLink()}>{sendingLink ? 'Enviando enlace…' : 'Recibir un enlace por correo'}</button>
      </form>
      <AkoraCredit />
    </div>
  </main>;

  return isAdmin ? <>{children}</> : <Suspense fallback={<Skeleton />}><StaffDashboard cashier={cashier} /></Suspense>;
}
