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
