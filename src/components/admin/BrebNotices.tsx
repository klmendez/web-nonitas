import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, RotateCcw, Volume2, VolumeX, X } from "lucide-react";
import { EmptyState, Skeleton } from "./AdminState";
import { Segmented } from "./ui/controls";
import { supabase } from "../../lib/supabase";
import { bogotaStart, bogotaToday, periodDates } from "../../lib/adminPeriods";

type Notice = { id: number; received_at: string; amount: number; payer: string; account_last4: string | null };
const fields = "id,received_at,amount,payer,account_last4";
const money = new Intl.NumberFormat("es-CO", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat("es-CO", { dateStyle: "short", timeStyle: "short", timeZone: "America/Bogota" });
const pageSize = 20;
const periods = ["Hoy", "Ayer", "Esta semana", "Este mes", "Todas las fechas"] as const;
type Period = typeof periods[number];
function historyRange(period: Period, today: string) {
  if (period === "Todas las fechas") return null;
  const anchor = bogotaStart(today);
  if (period === "Ayer") anchor.setUTCDate(anchor.getUTCDate() - 1);
  const dates = periodDates(anchor.toISOString().slice(0, 10),
    period === "Esta semana" ? "semana" : period === "Este mes" ? "mes" : "dia");
  return { from: bogotaStart(dates.from).toISOString(), until: bogotaStart(dates.until).toISOString() };
}
const greetingKey = "avena-breb-voice-welcomed";
let greetedThisSession = false;
const phrase = (n: Pick<Notice, "amount" | "payer">) => `Recibiste ${money.format(n.amount)} pesos de ${n.payer}.`;

function speak(text: string, report: (error: string) => void, done?: () => void) {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "es-CO";
  utterance.onend = () => done?.();
  utterance.onerror = event => {
    if (done || (event.error !== "interrupted" && event.error !== "canceled")) report("El navegador no pudo reproducir el aviso. Puedes repetirlo.");
  };
  window.speechSynthesis.speak(utterance);
}

export default function BrebNotices({ showHistory }: { showHistory: boolean }) {
  const [history, setHistory] = useState<Notice[]>([]);
  const [latest, setLatest] = useState<Notice | null>(null);
  const [period, setPeriod] = useState<Period>("Hoy");
  const [previous, setPrevious] = useState<Pick<Notice, "received_at" | "id">[]>([]);
  const before = previous.at(-1);
  const [more, setMore] = useState(false);
  const [sourceError, setSourceError] = useState("");
  const [audioError, setAudioError] = useState("");
  const [loading, setLoading] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(() => {
    try { return localStorage.getItem("avena-breb-voice") !== "off"; }
    catch { return true; }
  });
  const [voiceReady, setVoiceReady] = useState(false);
  const activated = useRef(false);
  const pendingId = useRef<number | null>(null);
  const [retryNotice, setRetryNotice] = useState<Pick<Notice, "id" | "amount" | "payer"> | null>(null);
  const playing = useRef(false);
  const [banner, setBanner] = useState<Notice | null>(null);
  const lastSeen = useRef<number | null>(null);
  const canSpeak = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

  useEffect(() => {
    if (!voiceEnabled || !canSpeak) return;
    let active = true;
    const enableAnnouncements = () => {
      if (active) { setAudioError(""); setVoiceReady(true); }
    };
    const unlock = () => {
      if (activated.current) return;
      activated.current = true;
      const greetOnce = () => {
        if (!active) return;
        let greeted = greetedThisSession;
        try { greeted ||= localStorage.getItem(greetingKey) === "1"; }
        catch { /* Usa la memoria de esta sesión. */ }
        if (greeted) { enableAnnouncements(); return; }
        greetedThisSession = true;
        try { localStorage.setItem(greetingKey, "1"); } catch { /* Almacenamiento restringido. */ }
        const utterance = new SpeechSynthesisUtterance("Voz de caja activada.");
        utterance.lang = "es-CO";
        utterance.onend = enableAnnouncements;
        utterance.onerror = () => {
          if (!active) return;
          activated.current = false;
          setAudioError("Toca la pantalla para activar la voz de caja.");
        };
        window.speechSynthesis.speak(utterance);
      };
      if (navigator.locks) void navigator.locks.request(greetingKey, greetOnce).catch(greetOnce);
      else greetOnce();
    };
    let resume = greetedThisSession || navigator.userActivation?.hasBeenActive;
    try { resume ||= localStorage.getItem(greetingKey) === "1"; } catch { /* Usa la sesión. */ }
    const timer = resume ? window.setTimeout(unlock, 0) : undefined;
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      activated.current = false;
      window.speechSynthesis.cancel();
    };
  }, [voiceEnabled, canSpeak]);

  useEffect(() => {
    const db = supabase;
    if (!db) { setSourceError("No hay conexión con Supabase."); return; }
    let alive = true;
    let busy = false;
    setLoading(true);
    const poll = async () => {
      if (busy) return;
      busy = true;
      try {
        const head = await db.from("breb_notices").select(fields).order("id", { ascending: false }).limit(1);
        if (head.error) throw head.error;
        if (!alive) return;
        const newest = head.data[0];
        setLatest(newest ?? null);
        if (newest && lastSeen.current !== null && newest.id > lastSeen.current) setBanner(newest);
        lastSeen.current = newest?.id ?? 0;
        if (showHistory) {
          const range = historyRange(period, bogotaToday());
          let query = db.from("breb_notices").select(fields)
            .order("received_at", { ascending: false }).order("id", { ascending: false });
          if (range) query = query.gte("received_at", range.from).lt("received_at", range.until);
          if (before && range && Date.parse(before.received_at) < Date.parse(range.from)) {
            setPrevious([]);
            return;
          }
          if (before) query = query.or(`received_at.lt.${before.received_at},and(received_at.eq.${before.received_at},id.lt.${before.id})`);
          const result = await query.limit(pageSize + 1);
          if (result.error) throw result.error;
          if (!alive) return;
          setHistory(result.data.slice(0,pageSize)); setMore(result.data.length > pageSize);
        }
        setSourceError("");
      } catch {
        if (alive) setSourceError("No pudimos actualizar los avisos. Reintentando…");
      } finally { busy = false; if (alive) setLoading(false); }
    };
    void poll();
    const interval = window.setInterval(poll, 8000);
    return () => { alive = false; clearInterval(interval); };
  }, [before, period, showHistory]);

  function playClaimed(n: Pick<Notice, "id" | "amount" | "payer">) {
    if (playing.current) return;
    playing.current = true;
    setRetryNotice(null);
    setAudioError("");
    speak(phrase(n), () => {
      playing.current = false;
      setRetryNotice(n);
    }, () => {
      playing.current = false;
      pendingId.current = null;
      try { sessionStorage.removeItem("avena-breb-pending-id"); } catch { /* Usa la sesión. */ }
    });
  }
  useEffect(() => {
    if (!voiceReady || !voiceEnabled || !supabase || retryNotice) return;
    const db = supabase;
    let active = true;
    let busy = false;
    const announce = async () => {
      if (busy || playing.current || document.visibilityState !== "visible" || window.speechSynthesis.speaking || window.speechSynthesis.pending) return;
      busy = true;
      try {
        if (!pendingId.current) {
          try { pendingId.current = Number(sessionStorage.getItem("avena-breb-pending-id")) || null; } catch { /* Usa la sesión. */ }
        }
        if (pendingId.current) {
          const result = await db.from("breb_notices").select("id,amount,payer").eq("id", pendingId.current).maybeSingle();
          if (result.error) throw result.error;
          if (!active) return;
          if (result.data) { playClaimed(result.data); return; }
          pendingId.current = null;
          try { sessionStorage.removeItem("avena-breb-pending-id"); } catch { /* Usa la sesión. */ }
        }
        const { data, error } = await db.rpc("claim_breb_announcement", { p_since: new Date(0).toISOString() });
        if (error) throw error;
                if (data?.[0]) {
          pendingId.current = data[0].id;
          try { sessionStorage.setItem("avena-breb-pending-id", String(data[0].id)); } catch { /* Usa la sesión. */ }
          if (active) playClaimed(data[0]);
        }
      } catch {
        if (active) setAudioError("No se pudo comprobar el siguiente aviso de voz. Reintentando…");
      } finally { busy = false; }
    };
    void announce();
    const timer = window.setInterval(announce, 3000);
    return () => { active = false; window.clearInterval(timer); };
  }, [voiceReady, voiceEnabled, retryNotice]);

  useEffect(() => {
    if (!banner) return;
    const timer = window.setTimeout(() => setBanner(null), 10000);
    return () => window.clearTimeout(timer);
  }, [banner]);
  useEffect(() => () => { if (canSpeak) window.speechSynthesis.cancel(); }, [canSpeak]);

  const voiceMessage = !canSpeak ? 'Este navegador no tiene lectura en voz alta.' : audioError
    || (voiceEnabled && !voiceReady ? 'La voz está activada. Toca la pantalla para comenzar a escuchar.' : '');
  if (!showHistory) return banner || retryNotice ? <div role="status" className="panel-float">
    <div>
      <strong>{banner ? `Nuevo aviso Bre-B · $ ${money.format(banner.amount)}` : 'Hay una transferencia sin leer en voz alta'}</strong>
      {banner && <p>Envió: {banner.payer}</p>}
      <Link to="/admin?seccion=breb">Ver historial</Link>
    </div>
    {retryNotice && voiceEnabled && <button type="button" className="panel-secondary" onClick={() => playClaimed(retryNotice)}>Escuchar</button>}
    {banner && <button type="button" className="panel-icon" aria-label="Cerrar aviso" onClick={() => setBanner(null)}><X size={18} /></button>}
  </div> : null;
  const toggleVoice = () => {
    setAudioError('');
    const enabled = !voiceEnabled;
    setVoiceEnabled(enabled);
    try { localStorage.setItem('avena-breb-voice', enabled ? 'on' : 'off'); } catch { /* Preferencia durante esta sesión. */ }
    if (!enabled) { setVoiceReady(false); window.speechSynthesis.cancel(); }
  };
  return <section className="breb-history panel-stack">
    <div className="panel-card panel-toolbar">
      <div className="panel-grow" role="status">
        {latest ? <><p className="panel-note">Último aviso · {date.format(new Date(latest.received_at))}</p><p><strong className="panel-figure">$ {money.format(latest.amount)}</strong> de {latest.payer}</p></> : <p className="panel-note">Todavía no hay avisos.</p>}
        {voiceMessage && <p className="panel-note">{voiceMessage}</p>}
      </div>
      {retryNotice && voiceEnabled && <button type="button" className="panel-primary" onClick={() => playClaimed(retryNotice)}>Escuchar pendiente</button>}
      <button type="button" className="panel-secondary" disabled={!latest || !canSpeak} onClick={() => { if (latest) speak(phrase(latest), setAudioError); }}><RotateCcw size={17} aria-hidden />Repetir</button>
      <button type="button" className="panel-secondary" disabled={!canSpeak} aria-pressed={voiceEnabled} onClick={toggleVoice}>
        {voiceEnabled ? <Volume2 size={18} aria-hidden /> : <VolumeX size={18} aria-hidden />}{voiceEnabled ? 'Desactivar voz' : 'Activar voz'}
      </button>
    </div>
    <Segmented label="Filtrar comprobantes por fecha" value={period} options={periods.map(option => ({ id: option, label: option }))}
      change={option => { if (option !== period) { setLoading(true); setPeriod(option); setPrevious([]); } }} />
    {sourceError && <p role="alert" className="panel-alert" data-kind="error">{sourceError}</p>}
    {loading ? <Skeleton label="Cargando avisos" /> : history.length > 0 && <div className="panel-data"><table>
      <thead><tr><th aria-sort="descending">Recibido</th><th>Quién envió</th><th>Valor</th><th>Cuenta receptora</th></tr></thead>
      <tbody>{history.map(n => <tr key={n.id}>
        <td data-cell="meta">{date.format(new Date(n.received_at))}</td>
        <td data-cell="title">{n.payer}</td>
        <td data-cell="value">$ {money.format(n.amount)}</td>
        <td data-cell="status">{n.account_last4 ? '•••• ' + n.account_last4 : 'Sin dato'}</td>
      </tr>)}</tbody>
    </table></div>}
    {!loading && !sourceError && !history.length && <EmptyState>No hay comprobantes para este período.</EmptyState>}
    {(before || more) && <nav aria-label="Páginas del historial" className="panel-pages"><span>Página {previous.length + 1}</span><div>
      <button type="button" className="panel-icon" aria-label="Página anterior" disabled={!before || loading} onClick={() => setPrevious(previous.slice(0, -1))}><ChevronLeft size={20} /></button>
      <button type="button" className="panel-icon" aria-label="Página siguiente" disabled={!more || loading} onClick={() => setPrevious([...previous, history[history.length - 1]])}><ChevronRight size={20} /></button>
    </div></nav>}
  </section>;
}
