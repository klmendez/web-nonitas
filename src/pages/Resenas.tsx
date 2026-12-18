import { useEffect, useState, type FormEvent } from "react";
import { Star } from "lucide-react";
import { supabase } from "../lib/supabase";
import { submissionIdentity, completeSubmission } from "../lib/submission";

type Review = { id: string; name: string; rating: number; comment: string };
export default function Resenas() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [form, setForm] = useState({ name: "", rating: 5, comment: "" });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    if (supabase) void supabase.from("reviews").select("id,name,rating,comment").eq("approved", true).order("created_at", { ascending: false }).limit(12).then(({ data, error }) => {
      if (!active) return;
      if (error) setMessage("No pudimos cargar las reseñas. Inténtalo más tarde.");
      else setReviews(data ?? []);
    });
    return () => { active = false; };
  }, []);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) { setMessage("No hay conexión para enviar tu reseña."); return; }
    if (busy) return;
    setBusy(true); setMessage("");
    const payload = { name: form.name.trim(), rating: form.rating, comment: form.comment.trim() };
    const identity = submissionIdentity("review", payload);
    const { error } = await supabase.rpc("submit_review", { p_name: payload.name, p_rating: payload.rating, p_comment: payload.comment, p_request_id: identity.requestId });
    setBusy(false);
    if (error) { setMessage("No pudimos enviar tu reseña. Inténtalo de nuevo."); return; }
    completeSubmission("review"); setForm({ name: "", rating: 5, comment: "" });
    setMessage("Gracias. Tu reseña quedó pendiente de aprobación.");
  };
  return <section className="wrap nonitas-reviews">
    <h1>Reseñas de Nonitas Panda</h1>
    <div className="nonitas-reviews-grid">
      <section aria-label="Reseñas publicadas">
        {reviews.length ? reviews.map(review => <article key={review.id}>
          <div className="review-stars" aria-label={`${review.rating} de 5 estrellas`}>
            {Array.from({ length: review.rating }, (_, i) => <Star key={i} size={16} fill="currentColor" aria-hidden="true" />)}
          </div>
          <p>{review.comment}</p>
          <strong>{review.name}</strong>
        </article>) : <p>Aún no hay reseñas publicadas.</p>}
      </section>
      <form onSubmit={submit}>
        <h2>Deja tu reseña</h2>
        <label>Nombre<input required minLength={2} maxLength={100} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
        <label>Calificación<select value={form.rating} onChange={e => setForm({ ...form, rating: Number(e.target.value) })}>
          {[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} {n === 1 ? 'estrella' : 'estrellas'}</option>)}
        </select></label>
        <label>Comentario<textarea required minLength={5} maxLength={2000} rows={4} value={form.comment} onChange={e => setForm({ ...form, comment: e.target.value })} /></label>
        <button disabled={busy} className="primary">{busy ? 'Enviando…' : 'Enviar reseña'}</button>
        {message && <p role="status">{message}</p>}
      </form>
    </div>
  </section>;
}
