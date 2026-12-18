export type Choices = Record<string, string[]>
export type Group = {
  id: string
  label: string
  options: string[]
  count: number
  min?: number
  extraPrices?: Record<string, number>
}

const sauces = ['Frutos rojos', 'Lechera', 'Chocolate', 'Arequipe']
const toppings = [
  'Chispas de colores',
  'Chips blancos',
  'Chips rosados',
  'Chips negros',
  'Chocorramo',
  'Chocmelos',
  'Mini chips',
  'Liquipops',
  'Masmelos',
  'Gusanitos',
  'Maní',
  'Fresa',
  'Moritas',
  'Queso',
  'MyM',
  'Oreo',
  'Chokis',
  'Piazza',
]
const jams = ['Mora', 'Maracuyá', 'Maracululo']
const coatings = ['Arequipe', 'Chocolate negro', 'Chocolate blanco']
const fruits = ['Fresa', 'Cereza', 'Durazno', 'Banano', 'Mango']
const group = (
  id: string,
  label: string,
  options: string[],
  count = 1,
): Group => ({ id, label, options, count })

export function groupsFor(sku: string, choices: Choices): Group[] {
  const selected = choices.acompanamiento?.[0]
  if (sku === 'donitas')
    return [
      group('salsas', 'Salsas', sauces, 2),
      group('toppings', 'Toppings', toppings, 3),
    ]
  if (sku === 'especiales')
    return [
      group('salsas', 'Salsa', sauces),
      group('toppings', 'Toppings', toppings, 3),
    ]
  if (sku === 'fresas-pequenas')
    return [
      group('salsas', 'Salsa', sauces),
      group('toppings', 'Toppings', toppings, 2),
    ]
  if (sku === 'fresas-medianas')
    return [
      group('salsas', 'Salsas', sauces, 2),
      group('toppings', 'Toppings', toppings, 3),
    ]
  if (sku === 'oblea-sencilla')
    return [
      group('mermelada', 'Mermelada', jams),
      group('topping', 'Topping', [
        'Chips de chocolate blanco',
        'Chips de chocolate negro',
        'Maní',
        'Chispitas de colores',
      ]),
    ]
  if (sku === 'oblea-explosiva')
    return [
      group('mermelada', 'Mermelada', ['Mora', 'Maracuyá']),
      group('topping', 'Topping', ['Quipitos', 'Perlas explosivas', 'Oreo']),
    ]
  if (sku === 'oblea-premium')
    return [
      group(
        'forrajes',
        'Forrajes para las tapas',
        [
          'Mermelada de mora',
          'Mermelada de maracuyá',
          'Chocolate negro',
          'Chocolate blanco',
        ],
        2,
      ),
      group('acompanamiento', 'Acompañamiento', [
        'Chocorramo',
        'Gansito',
        'Fruta',
      ]),
      ...(selected === 'Fruta'
        ? [group('frutas', 'Frutas', ['Fresa', 'Cereza', 'Durazno'], 2)]
        : []),
    ]
  if (sku === 'cuchareable-oblea')
    return [
      group('mermelada', 'Mermelada', jams),
      group('forraje', 'Forraje', coatings),
      group('acompanamiento', 'Acompañamiento', [
        'Chocorramo',
        'Gansito',
        'Fruta',
      ]),
      ...(selected === 'Fruta' ? [group('frutas', 'Frutas', fruits, 2)] : []),
    ]
  if (sku === 'cuchareable-grande')
    return [
      group('mermelada', 'Mermelada', jams),
      group('forraje', 'Forraje', coatings),
      group('acompanamiento', 'Combinación', [
        'Chocorramo + 1 topping',
        'Gansito + 1 fruta',
        '3 frutas',
      ]),
      ...(selected === 'Chocorramo + 1 topping'
        ? [group('topping', 'Topping', toppings)]
        : []),
      ...(selected === 'Gansito + 1 fruta'
        ? [group('frutas', 'Fruta', fruits)]
        : []),
      ...(selected === '3 frutas'
        ? [group('frutas', 'Frutas', fruits, 3)]
        : []),
    ]
  if (sku === 'choco-bowl')
    return [
      group('combinacion', 'Combinación', [
        'Solo fresas',
        'Fresas y banano',
        'Fresas y donitas',
        'Fresas y brownie',
      ]),
    ]
  if (sku === 'choco-blank')
    return [
      group('mermelada', 'Mermelada', ['Maracuyá', 'Maracululo']),
      group('combinacion', 'Combinación', [
        'Mango',
        'Mango y durazno',
        'Mango y fresas',
      ]),
    ]
  if (['merengon-mini', 'merengon-mediano', 'merengon-grande'].includes(sku))
    return [group('salsa', 'Para acompañar', ['Arequipe', 'Lechera'])]
  return []
}

export function cleanChoices(sku: string, source: unknown): Choices {
  if (!source || typeof source !== 'object') return {}
  const input = source as Record<string, unknown>
  const parent = Array.isArray(input.acompanamiento) ? input.acompanamiento : []
  const groups = groupsFor(sku, { acompanamiento: parent })
  return Object.fromEntries(
    groups.map((group) => {
      const values = input[group.id]
      return [
        group.id,
        Array.isArray(values)
          ? [...new Set(values)]
              .filter((value) => group.options.includes(value))
              .slice(0, group.count)
          : [],
      ]
    }),
  )
}

export const validChoices = (groups: Group[], choices: Choices) =>
  groups.every((group) => {
    const values = choices[group.id] ?? []
    return (
      values.length >= (group.min ?? group.count) &&
      values.length <= group.count &&
      new Set(values).size === values.length &&
      values.every((value) => group.options.includes(value))
    )
  })

export const isCustomizable = (sku: string) => groupsFor(sku, {}).length > 0

export const extraPrice = (group: Group, option: string) =>
  group.extraPrices?.[option] ?? 0

export const unitPrice = (
  product: { photo: string; price: number },
  choices: Choices,
) =>
  groupsFor(product.photo, choices).reduce(
    (total, group) =>
      total +
      (choices[group.id] ?? []).reduce(
        (sum, value) => sum + extraPrice(group, value),
        0,
      ),
    product.price,
  )

export const selectedOptions = (sku: string, choices: Choices) =>
  groupsFor(sku, choices).flatMap((group) =>
    (choices[group.id] ?? []).map((option) => ({
      label: group.label,
      option,
      cost: extraPrice(group, option),
    })),
  )
