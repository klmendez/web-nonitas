export type TableLayout = { tables: number; bars: number }

function placeId(kind: 'tables' | 'bars', number: number) {
  if (kind === 'tables') return number <= 5 ? number : 100 + number
  return number <= 4 ? 5 + number : 200 + number
}

export function placesFor(layout: TableLayout) {
  return {
    tables: Array.from({ length: layout.tables }, (_, index) => placeId('tables', index + 1)),
    bars: Array.from({ length: layout.bars }, (_, index) => placeId('bars', index + 1)),
  }
}

export function isBar(place: number) {
  return (place >= 6 && place <= 9) || place > 200
}

export function placeLabel(place: number | string) {
  const id = Number(place)
  if (isBar(id)) return `Barra ${id > 200 ? id - 200 : id - 5}`
  return `Mesa ${id > 100 ? id - 100 : id}`
}
