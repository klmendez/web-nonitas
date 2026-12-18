import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Plus } from 'lucide-react'
import { money, type Product } from './menu'
import ProductPhoto from './ProductPhoto'
import ProductOptions from './ProductOptions'
import type { ItemDetails } from './cart'

type Props = {
  position: RefObject<number>
  subtotal: number
  products: Product[]
  onAdd: (product: Product, units: ItemDetails[]) => void
}

const entranceDirections = ['left', 'right', 'top'] as const

export default function Catalog({ position, onAdd, subtotal, products }: Props) {
  const categories = [...new Set(products.map(({ category }) => category))]
  const firstCategory = categories[0]
  const sections = categories.map((name) => ({
    name,
    products: products.filter((product) => product.category === name),
  }))
  const [active, setActive] = useState(firstCategory)
  const [product, setProduct] = useState<Product | null>(null)
  const rail = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const bar = rail.current!
    const groups = Array.from(
      list.current!.querySelectorAll<HTMLElement>('[data-category]'),
    ).reverse()
    let frame = 0

    function trackSection() {
      frame = 0
      const line = bar.getBoundingClientRect().bottom + 26
      const atBottom =
        window.scrollY > 0 &&
        Math.ceil(window.scrollY + window.innerHeight) >=
          document.documentElement.scrollHeight - 2
      const current = atBottom
        ? groups[0]
        : groups.find((section) => section.getBoundingClientRect().top <= line)
      setActive(current?.dataset.category ?? firstCategory)
    }

    function schedule() {
      if (location.hash !== '#carta') return
      position.current = window.scrollY
      if (!frame) frame = requestAnimationFrame(trackSection)
    }

    window.scrollTo(0, position.current)
    trackSection()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)

    let reveal: IntersectionObserver | undefined
    if ('IntersectionObserver' in window) {
      reveal = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue
            entry.target.classList.add('in-view')
            reveal?.unobserve(entry.target)
          }
        },
        { threshold: 0.08 },
      )
      list
        .current!.querySelectorAll('.product')
        .forEach((postre) => reveal?.observe(postre))
    }
    return () => {
      reveal?.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [position, products, firstCategory])

  useLayoutEffect(() => {
    const row = rail.current!.querySelector<HTMLElement>('.pills')!
    const pill = row.querySelector<HTMLButtonElement>('[aria-current]')
    if (!pill) return
    const offset =
      pill.getBoundingClientRect().left - row.getBoundingClientRect().left
    row.scrollTo({
      left: row.scrollLeft + offset - (row.clientWidth - pill.offsetWidth) / 2,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    })
  }, [active])

  function goTo(index: number) {
    const current = list.current!.children[index]
    const bar = rail.current!
    const header = document.querySelector('.bar')!
    const top = window.scrollY + current.getBoundingClientRect().top
    window.scrollTo({
      top: Math.max(
        0,
        top - header.getBoundingClientRect().bottom - bar.offsetHeight - 10,
      ),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    })
  }

  return (
    <section className="catalog">
      <div className="wrap catalog-title">
        <h1>Nuestra carta</h1>
        {!products.length && <p>Por el momento no hay productos disponibles.</p>}
      </div>
      <div className="category-bar" ref={rail}>
        <nav className="wrap pills" aria-label="Categorías de la carta">
          {sections.map(({ name }, index) => (
            <button
              key={name}
              aria-current={active === name ? 'location' : undefined}
              onClick={() => goTo(index)}
            >
              {name}
            </button>
          ))}
        </nav>
      </div>
      <div className="wrap catalog-list" ref={list}>
        {sections.map(({ name, products: desserts }, sectionIndex) => (
          <section
            key={name}
            className="catalog-group"
            data-category={name}
            aria-labelledby={`category-${sectionIndex}`}
          >
            <h2 id={`category-${sectionIndex}`}>{name}</h2>
            {desserts.map((postre) => {
              const index = products.indexOf(postre)
              return (
              <article
                className={`product ${index % 2 ? 'flipped' : ''}`}
                data-entrance={entranceDirections[index % entranceDirections.length]}
                key={postre.photo}
              >
                <div className="product-copy">
                  <h3>{postre.name}</h3>
                  <p>{postre.description}</p>
                  <div className="product-action">
                    <strong>{money(postre.price)}</strong>
                    <button
                      aria-label={`Elegir ${postre.name}`}
                      aria-haspopup="dialog"
                      onClick={() => setProduct(postre)}
                    >
                      <Plus size={21} aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="product-image">
                  <ProductPhoto
                    product={postre}
                    sizes="(min-width: 850px) 420px, 54vw"
                    eager={sectionIndex === 0}
                  />
                </div>
              </article>
              )
            })}
          </section>
        ))}
      </div>
      {product && (
        <ProductOptions
          product={product}
          onClose={() => setProduct(null)}
          subtotal={subtotal}
          onSave={(details) => onAdd(product, details)}
        />
      )}
    </section>
  )
}
