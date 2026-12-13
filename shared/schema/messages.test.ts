import { describe, expect, it } from 'vitest'
import type { z } from 'zod'
import { issueMessage } from './messages.ts'

const issue = (fields: Record<string, unknown>) =>
  ({ path: [], message: '', input: 1, ...fields }) as unknown as z.core.$ZodIssue

describe('T002-8 issue messages', () => {
  it.each([
    ['a wrong type with no Chinese name', { code: 'invalid_type', expected: 'bigint' }],
    ['a key with no inner issue', { code: 'invalid_key', issues: [] }],
    ['an unknown kind', { code: 'not_multiple_of', divisor: 2 }],
    ['a short string', { code: 'too_small', origin: 'string', minimum: 2 }],
  ])('%s is in both languages', (_, fields) => {
    const { en, cn } = issueMessage(issue(fields))
    expect(en).not.toBe('')
    expect(cn).not.toBe('')
  })
})
