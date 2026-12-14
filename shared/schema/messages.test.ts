import { expect, it } from 'vitest'
import { z } from 'zod'
import { issueMessage } from './messages.ts'

it.each([
  ['a list that is too long', z.array(z.number()).max(1), [1, 2], 'At most 1 entries'],
  ['a type with no plain name', z.bigint(), 'a', 'Not a valid value'],
  ['a rule with no message of its own', z.number().multipleOf(2), 3, 'Not a valid value'],
])('explains %s', (_name, schema: z.ZodType, input: unknown, message) => {
  const [issue] = schema.safeParse(input, { reportInput: true }).error?.issues ?? []
  expect(issue && issueMessage(issue).en).toBe(message)
})
