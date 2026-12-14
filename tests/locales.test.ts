import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LOCALES } from '../shared/schema/locales'

type Messages = { [key: string]: string | Messages }

const read = (code: string) =>
  JSON.parse(readFileSync(`i18n/locales/${code}.json`, 'utf8')) as Messages

const keys = (messages: Messages, prefix = ''): string[] =>
  Object.entries(messages).flatMap(([key, value]) =>
    typeof value === 'string' ? [`${prefix}${key}`] : keys(value, `${prefix}${key}.`),
  )

const text = (messages: Messages, key: string) =>
  key.split('.').reduce<string | Messages>((node, part) => (node as Messages)[part]!, messages)

describe('visible text', () => {
  it('every language has the same keys', () => {
    const [first, ...rest] = LOCALES.map((code) => keys(read(code)).sort())
    for (const other of rest) expect(other).toEqual(first)
  })

  it('no text is empty', () => {
    for (const code of LOCALES) {
      const messages = read(code)
      for (const key of keys(messages)) expect(text(messages, key), `${code} ${key}`).not.toBe('')
    }
  })
})
