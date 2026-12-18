import { products, type Product } from './menu'
import {
  cleanChoices,
  groupsFor,
  isCustomizable,
  unitPrice,
  validChoices,
  type Choices,
} from './options'

export type Item = {
  id: string
  product: Product
  qty: number
  choices: Choices
  note: string
}
export type ItemDetails = Pick<Item, 'choices' | 'qty' | 'note'>
type Cart = { items: Item[]; notes: string; notice: string }
export const MAX_QUANTITY = 99
const key = 'nonitas-order-v1'
const empty: Cart = { items: [], notes: '', notice: '' }
const getNote = (value: unknown) =>
  typeof value === 'string' ? value.slice(0, 300) : ''
export const itemTotal = ({ product, qty, choices }: Item) =>
  unitPrice(product, choices) * qty
export const cartTotal = (items: Item[]) =>
  items.reduce((total, item) => total + itemTotal(item), 0)

export function splitUnits(item: Item): Item[] {
  if (!isCustomizable(item.product.photo) || item.qty === 1) return [item]
  return Array.from({ length: item.qty }, (_, index) => ({
    ...item,
    id: index === 0 ? item.id : `${item.id}-unidad-${index + 1}`,
    qty: 1,
  }))
}

export function reviewItem(item: Item) {
  if (!validChoices(groupsFor(item.product.photo, item.choices), item.choices))
    return 'Revisa las opciones de este producto.'
  if (item.qty < 1 || item.qty > MAX_QUANTITY || !Number.isInteger(item.qty))
    return 'Revisa la cantidad.'
  return ''
}

export function loadCart(catalog = products): Cart {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!Array.isArray(saved?.lines)) return empty
    const items: Item[] = []
    let changed = false
    for (const line of saved.lines) {
      if (!line || typeof line.id !== 'string' || typeof line.sku !== 'string')
        continue
      const product = catalog.find(({ photo }) => photo === line.sku)
      if (
        !product ||
        !Number.isInteger(line.qty) ||
        line.qty < 1 ||
        line.qty > MAX_QUANTITY
      ) {
        changed = true
        continue
      }
      const choices = cleanChoices(product.photo, line.choices)
      const item = {
        id: line.id,
        product,
        choices,
        qty: line.qty,
        note: getNote(line.note),
      }
      if (line.unit !== unitPrice(product, choices) || reviewItem(item))
        changed = true
      for (const unit of splitUnits(item)) {
        if (!items.some((existing) => existing.id === unit.id)) items.push(unit)
      }
    }
    return {
      items,
      notes: getNote(saved.notes),
      notice: changed
        ? 'La carta cambió desde tu última visita. Revisa las opciones y el total del pedido.'
        : '',
    }
  } catch {
    return empty
  }
}

export function saveCart(items: Item[], notes: string) {
  try {
    const lines = items.map(({ id, product, qty, choices, note }) => ({
      id,
      sku: product.photo,
      qty,
      choices,
      note,
      unit: unitPrice(product, choices),
    }))
    localStorage.setItem(key, JSON.stringify({ lines, notes }))
  } catch {
    // The order remains usable if the device blocks storage.
  }
}
