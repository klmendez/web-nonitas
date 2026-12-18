export type Product = {
  id?: string
  imageUrl?: string | null
  photo: string
  name: string
  category: string
  price: number
  description: string
}
export const products: Product[] = [
  {
    photo: 'donitas',
    category: 'Donitas',
    name: 'Donitas sencillas',
    price: 10000,
    description: '2 salsas y 3 toppings a tu gusto.',
  },
  {
    photo: 'especiales',
    category: 'Donitas',
    name: 'Donitas especiales',
    price: 13800,
    description: 'Crema de la casa, 1 salsa y 3 toppings.',
  },
  {
    photo: 'fresas-pequenas',
    category: 'Fresas con crema',
    name: 'Fresas con crema pequeñas',
    price: 10000,
    description: 'Fresas y crema de la casa con 1 salsa y 2 toppings.',
  },
  {
    photo: 'fresas-medianas',
    category: 'Fresas con crema',
    name: 'Fresas con crema medianas',
    price: 13000,
    description: 'Más fresas y crema, con 2 salsas y 3 toppings a tu gusto.',
  },
  {
    photo: 'oblea-sencilla',
    category: 'Obleas',
    name: 'Oblea sencilla',
    price: 5000,
    description:
      'Arequipe, queso y mermelada entre dos tapas. Elige 1 topping.',
  },
  {
    photo: 'oblea-explosiva',
    category: 'Obleas',
    name: 'Oblea explosiva',
    price: 8000,
    description:
      'Crema, queso, arequipe y mermelada de mora o maracuyá, más 1 topping.',
  },
  {
    photo: 'oblea-premium',
    category: 'Obleas',
    name: 'Oblea premium',
    price: 10000,
    description:
      'Dos tapas a tu gusto con crema, queso y fruta, Gansito o Chocorramo.',
  },
  {
    photo: 'cuchareable-oblea',
    category: 'Obleas cuchareables',
    name: 'Oblea cuchareable',
    price: 14000,
    description:
      'Trozos de oblea con crema, queso, mermelada y el forraje que elijas.',
  },
  {
    photo: 'cuchareable-grande',
    category: 'Obleas cuchareables',
    name: 'Oblea cuchareable grande',
    price: 18000,
    description:
      'Crema, queso y mermelada con 1 forraje. Combínala con torta o frutas.',
  },
  {
    photo: 'choco-bowl',
    category: 'Choco bowls',
    name: 'Choco bowl',
    price: 18000,
    description:
      'Fresas, crema y chocolate negro. Prueba con banano, donitas o brownie.',
  },
  {
    photo: 'choco-blank',
    category: 'Choco bowls',
    name: 'Choco blank',
    price: 18000,
    description:
      'Mango con crema, chocolate blanco y mermelada de maracuyá o maracululo.',
  },
  {
    photo: 'merengon-mini',
    category: 'Merengones',
    name: 'Merengón mini',
    price: 13000,
    description: 'Suspiros artesanales, crema y frutas con arequipe o lechera.',
  },
  {
    photo: 'merengon-mediano',
    category: 'Merengones',
    name: 'Merengón mediano',
    price: 16000,
    description:
      'Capas de suspiros, crema y frutas. Termina con lechera o arequipe.',
  },
  {
    photo: 'merengon-grande',
    category: 'Merengones',
    name: 'Merengón grande',
    price: 20000,
    description:
      'Una porción para compartir con suspiros, frutas, crema y tu salsa favorita.',
  },
  {
    photo: 'klim',
    category: 'Cuchareables',
    name: 'Cuchareable leche Klim',
    price: 14000,
    description: 'Capas de crema y migas de galleta cubiertas de leche Klim.',
  },
  {
    photo: 'fresas-postre',
    category: 'Cuchareables',
    name: 'Cuchareable fresas con crema',
    price: 14000,
    description: 'Fresas en trozos entre capas de crema y migas de galleta.',
  },
  {
    photo: 'oreo',
    category: 'Cuchareables',
    name: 'Cuchareable Oreo',
    price: 14000,
    description: 'Crema y galleta Oreo triturada en cada cucharada.',
  },
]
export const categories = [
  ...Array.from(new Set(products.map((p) => p.category))),
]
export const money = (value: number) => `$${value.toLocaleString('es-CO')}`

export function photoUrl(product: Product) {
  const path = product.imageUrl || (products.some(({ photo }) => photo === product.photo)
    ? `/nonitas/carta/${product.photo}.webp`
    : '/nonitas/logo.webp')
  return path.startsWith('/nonitas/')
    ? `${import.meta.env?.BASE_URL ?? '/'}${path.slice(1)}`
    : path
}
