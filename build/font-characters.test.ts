import { expect, it } from 'vitest'
import { cssContent, fontCharacters, fontSlices, unicodeRange } from './font-characters.ts'

it('keeps every character used in the text of the JSON files, once each', () => {
  const characters = fontCharacters([
    JSON.stringify({ title: { en: 'Light', cn: '灯光设计' }, tags: ['照明', '设计'], year: 2024 }),
    '{"body": "\\u5149 𠀋"}',
  ])
  for (const character of ['灯', '光', '设', '计', '照', '明', '\u5149', '𠀋']) {
    expect(characters).toContain(character)
  }
  expect(characters.match(/设/g)).toHaveLength(1)
})

it('always has basic Latin and Chinese punctuation, even with no content', () => {
  const characters = fontCharacters([])
  for (const character of ['A', 'z', '0', '，', '。', '「', '」', '：', '—', '…', '·']) {
    expect(characters).toContain(character)
  }
})

it('leaves out curly quotes, which the Latin fonts draw', () => {
  expect(fontCharacters([JSON.stringify({ cn: '“灯”‘光’' })])).not.toMatch(/[“”‘’]/)
})

it('keeps the characters that styles add with content', () => {
  const style = `.down::after { content: '↓' / ''; } .x::before { content: "×"; } a { align-content: start; }`
  expect(cssContent(style)).toEqual(['↓', '×'])
  expect(fontCharacters([], [style])).toContain('↓')
})

it('slices the characters: those on every page, then names and titles, then the rest by how many files use them', () => {
  const ui = JSON.stringify({ nav: '项目' })
  const files = [
    { title: '灯', body: '光'.repeat(30) },
    { title: '一', body: '光三'.repeat(15) },
    { title: '二', body: '三'.repeat(30) },
  ].map((file) => JSON.stringify(file))
  const [first, ...rest] = fontSlices([ui], [ui, ...files], 3)
  expect(first).toBe(fontCharacters([ui]))
  expect(rest).toEqual(['一二灯', '三光'])
  expect(unicodeRange('灯A')).toBe('U+706f,U+41')
})
