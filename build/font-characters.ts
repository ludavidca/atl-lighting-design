const range = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, index) => String.fromCodePoint(first + index))

const ALWAYS = [
  ...range(0x20, 0x7e),
  '·',
  ...range(0x2010, 0x2027),
  ...range(0x3000, 0x303f),
  ...range(0xff01, 0xff5e),
]

// Marcellus and Commissioner draw curly quotes narrow, but Chrome narrows a CJK bracket
// beside a quote as if it were full width when the Chinese font has a glyph for it.
const isQuote = (character: string) => character >= '\u2018' && character <= '\u201f'

const strings = (value: unknown): string[] => {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(strings)
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings)
  return []
}

export function cssContent(source: string): string[] {
  return [...source.matchAll(/content:\s*(?:'([^']*)'|"([^"]*)")/g)].map(
    ([, single, double]) => single ?? double ?? '',
  )
}

export function fontCharacters(jsonTexts: string[], styles: string[] = []): string {
  const characters = new Set(ALWAYS)
  const texts = [
    ...jsonTexts.flatMap((json) => strings(JSON.parse(json))),
    ...styles.flatMap(cssContent),
  ]
  for (const text of texts) {
    for (const character of text) characters.add(character)
  }
  return [...characters]
    .filter((character) => !isQuote(character))
    .sort()
    .join('')
}

const SHORT = 20

export function fontSlices(
  everyPage: string[],
  documents: string[],
  size: number,
  styles: string[] = [],
): string[] {
  const first = fontCharacters(everyPage, styles)
  const score = new Map<string, number>()
  for (const document of documents) {
    const weights = new Map<string, number>()
    for (const text of strings(JSON.parse(document))) {
      const weight = Array.from(text).length <= SHORT ? 1000 : 1
      for (const character of text) {
        weights.set(character, Math.max(weights.get(character) ?? 0, weight))
      }
    }
    for (const [character, weight] of weights) {
      score.set(character, (score.get(character) ?? 0) + weight)
    }
  }
  const rest = [...score]
    .filter(([character]) => !first.includes(character) && !isQuote(character))
    .sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))
    .map(([character]) => character)
  const slices = [first]
  for (let start = 0; start < rest.length; start += size) {
    slices.push(rest.slice(start, start + size).join(''))
  }
  return slices
}

export function unicodeRange(characters: string): string {
  return Array.from(characters)
    .map((c) => `U+${Number(c.codePointAt(0)).toString(16)}`)
    .join(',')
}
