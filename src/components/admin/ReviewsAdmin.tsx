import { useCallback, useState } from 'react'
import { Check, EyeOff } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { EmptyState, ErrorState, Skeleton } from './AdminState'
import { Badge, Segmented } from './ui/controls'
import { notify } from './ui/feedback'
import { useViewParams } from './ui/useViewParams'
import { useInitialLoad } from './ui/useInitialLoad'

type Review = { id: string; name: string; rating: number; comment: string; approved: boolean; created_at: string }
const date = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', dateStyle: 'medium' })

export default function ReviewsAdmin() {
  const { get, set } = useViewParams()
  const [reviews, setReviews] = useState<Review[] | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState('')
  const load = useCallback(async () => {
    const result = await supabase!.from('reviews').select('id,name,rating,comment,approved,created_at').order('approved').order('created_at', { ascending: false })
    if (result.error) return setError(result.error.message)
    setReviews(result.data)
    setError('')
  }, [])
  useInitialLoad(load)

  const moderate = async (review: Review) => {
    if (saving) return
    setSaving(review.id)
    const approved = !review.approved
    const result = await supabase!.from('reviews').update({ approved }).eq('id', review.id).select('id').single()
    if (result.error) notify('No se pudo actualizar la reseña. Inténtalo de nuevo.', 'error')
    else {
      notify(approved ? 'Reseña aprobada y publicada.' : 'Reseña oculta.')
      await load()
    }
    setSaving('')
  }

  if (!reviews) return error ? <ErrorState retry={() => void load()}>{error}</ErrorState> : <Skeleton label="Cargando reseñas" />
  const filter = get('estado') === 'pendientes' || get('estado') === 'publicadas' ? get('estado') : 'todas'
  const of = (id: string) => reviews.filter(review => id === 'todas' || review.approved === (id === 'publicadas'))
  const visible = of(filter)
  return <div className="panel-stack">
    <Segmented label="Filtrar reseñas" value={filter} change={value => set({ estado: value === 'todas' ? null : value })}
      options={[['todas', 'Todas'], ['pendientes', 'Por aprobar'], ['publicadas', 'Publicadas']].map(([id, label]) => ({ id, label, count: of(id).length }))} />
    {error && <p role="alert" className="panel-alert" data-kind="error"><span>{error}</span><button type="button" className="panel-text" onClick={() => void load()}>Reintentar</button></p>}
    {visible.length > 0 ? <ul className="panel-card panel-list reviews" aria-label="Moderación de reseñas">{visible.map(review => <li key={review.id}>
      <div><strong>{review.name}</strong> <span className="review-stars" aria-label={`${review.rating} de 5 estrellas`}>★ {review.rating}/5</span>
        <p className="review-text">{review.comment}</p>
        <small>{date.format(new Date(review.created_at))}</small></div>
      <Badge tone={review.approved ? 'ok' : 'warn'}>{review.approved ? 'Publicada' : 'Por aprobar'}</Badge>
      <button type="button" className={review.approved ? 'panel-secondary' : 'panel-primary'} aria-label={(review.approved ? 'Ocultar' : 'Aprobar') + ' reseña de ' + review.name} disabled={Boolean(saving)} onClick={() => void moderate(review)}>
        {review.approved ? <EyeOff size={17} aria-hidden /> : <Check size={17} aria-hidden />}{saving === review.id ? 'Guardando…' : review.approved ? 'Ocultar' : 'Aprobar'}
      </button>
    </li>)}</ul> : <EmptyState reset={reviews.length ? () => set({ estado: null }) : undefined}>{!reviews.length ? 'Todavía no hay reseñas.' : filter === 'pendientes' ? 'No hay reseñas por aprobar.' : 'No hay reseñas publicadas.'}</EmptyState>}
  </div>
}
