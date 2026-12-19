const message = 'Venimos desde el sitio web de Nonitas Panda y nos interesa un menú web como ese'
const akoraUrl = `https://api.whatsapp.com/send?phone=573148320587&text=${encodeURIComponent(message)}`

/** Crédito de Akora: abre su WhatsApp. `compact` muestra solo la marca en el menú comprimido. */
export default function AkoraCredit({ compact = false }: { compact?: boolean }) {
  return <a className="akora-credit" href={akoraUrl} target="_blank" rel="noreferrer"
    aria-label={compact ? 'Desarrollado por Akora' : undefined} title="Escribir a Akora por WhatsApp">
    {compact ? 'Akora' : 'Desarrollado por Akora'}
  </a>
}

/** El crédito en una franja siempre visible al borde inferior; su alto es `--credit` (base.css). */
export function AkoraBar() {
  return <div className="akora-bar"><AkoraCredit /></div>
}
