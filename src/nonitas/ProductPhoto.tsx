import { photoUrl, type Product } from './menu'
import { photoDimensions } from './photoDimensions'
import { sitePath } from '../lib/sitePath'

type Props = {
  product: Product
  sizes: string
  className?: string
  eager?: boolean
  alt?: string
}

export default function ProductPhoto({
  product,
  sizes,
  className,
  eager,
  alt = '',
}: Props) {
  const url = photoUrl(product)
  const dimensions = photoDimensions[product.photo]
  const matchesCatalogPhoto = url === sitePath(`nonitas/carta/${product.photo}.webp`)
    || url === `https://ocmwzvrtouzcdshzwxci.supabase.co/storage/v1/object/public/nonitas-catalog-images/carta/${product.photo}.webp`
  const { width, height, sizes: variants } = dimensions ?? { width: 400, height: 400, sizes: [] }
  const srcSet = dimensions && matchesCatalogPhoto ? [
    ...variants.map(
      (size) => `${url.replace('.webp', `-${size}.webp`)} ${size}w`,
    ),
    `${url} ${width}w`,
  ].join(', ') : undefined
  return (
    <img
      className={className}
      src={url}
      srcSet={srcSet}
      sizes={sizes}
      width={width}
      height={height}
      alt={alt}
      decoding="async"
      loading={eager ? 'eager' : 'lazy'}
    />
  )
}
