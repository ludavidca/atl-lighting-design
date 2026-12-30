import type { Image, Text } from '../../../../shared/schema/content'
import { LANGUAGE_TAGS } from '../../../../shared/schema/locales'
import { words, type Lang, type WordKey } from '../words'
import type { Difference } from './diff'
import { fieldWord } from './field-names'

export type Shown =
  | { kind: 'text'; label: string; before: string; after: string }
  | { kind: 'photos'; label: string; added: Image[]; removed: Image[] }
  | { kind: 'photo'; label: string; before?: Image; after?: Image }
  | { kind: 'note'; label: string; text: string; photos: Image[] }

const NAMED = /(^|\.)(category|body)$/

export function describe(
  file: string,
  found: readonly Difference[],
  lang: Lang,
  names: Readonly<Record<string, Text>>,
): Shown[] {
  const w = (key: WordKey) => words[key][lang]
  const label = (field: string, side?: Lang) => {
    const key = fieldWord(file, field)
    const marker = side === 'en' ? w('inEnglish') : side === 'cn' ? w('inChinese') : ''
    return `${key ? w(key) : ''}${marker}`
  }
  const named = (value: string) => names[value]?.[lang] || names[value]?.en || value
  const shown = (value: string, field: string) =>
    value === '' ? w('emptyText') : NAMED.test(field) ? named(value) : value

  return found.map((item): Shown => {
    switch (item.kind) {
      case 'text':
        return {
          kind: 'text',
          label: label(item.field, item.side),
          before: shown(item.before, item.field),
          after: shown(item.after, item.field),
        }
      case 'date': {
        const day = (value: string) =>
          value ? dateFormat(lang).format(new Date(`${value}T00:00:00Z`)) : w('emptyText')
        return {
          kind: 'text',
          label: label(item.field),
          before: day(item.before),
          after: day(item.after),
        }
      }
      case 'switch': {
        const hidden = item.field === 'hidden'
        const text = hidden
          ? w(item.on ? 'hidden' : 'shownOnWebsite')
          : `${label(item.field)}${w('colon')}${w(item.on ? 'yes' : 'no')}`
        return { kind: 'note', label: '', text, photos: [] }
      }
      case 'photos':
        return {
          kind: 'photos',
          label: label(item.field),
          added: item.added,
          removed: item.removed,
        }
      case 'photo':
        return { kind: 'photo', label: label(item.field), ...pick(item.before, item.after) }
      case 'cropped':
        return {
          kind: 'photo',
          label: [label(item.field), w('crop')].filter(Boolean).join(' · '),
          before: item.before,
          after: item.after,
        }
      case 'reordered':
        return { kind: 'note', label: label(item.field), text: w('orderChanged'), photos: [] }
      case 'item': {
        const name =
          typeof item.name === 'string' ? named(item.name) : item.name?.[lang] || item.name?.en
        const verb = w(item.change === 'added' ? 'changeAdded' : 'changeDeleted')
        return {
          kind: 'note',
          label: label(item.field),
          text: name ? `${verb}${w('colon')}${name}` : verb,
          photos: item.photos,
        }
      }
    }
  })
}

const dateFormat = (lang: Lang) =>
  new Intl.DateTimeFormat(LANGUAGE_TAGS[lang], { dateStyle: 'long', timeZone: 'UTC' })

const pick = (before?: Image, after?: Image) => ({
  ...(before ? { before } : {}),
  ...(after ? { after } : {}),
})
