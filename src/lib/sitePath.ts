export function sitePath(path: string) {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`
}

/** Las fotos de la carta se guardan como /nonitas/…; las subidas traen su dirección completa. */
export const imageUrl = (url: string) => url.startsWith('/') ? sitePath(url) : url
