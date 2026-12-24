import { HttpsError, type CallableRequest } from 'firebase-functions/https'
import { MESSAGES, type MessageKey } from '../../../shared/schema/messages.ts'

type Code =
  'permission-denied' | 'not-found' | 'invalid-argument' | 'resource-exhausted' | 'unavailable'

export const refuse = (code: Code, key: MessageKey) =>
  new HttpsError(code, MESSAGES[key].en, MESSAGES[key])

export function requireEditor(request: CallableRequest): { uid: string; email: string } {
  const auth = request.auth
  const email = auth?.token.email
  if (
    !email ||
    auth.token.email_verified !== true ||
    auth.token.editor !== true ||
    email.toLowerCase() !== auth.token.editorEmail
  ) {
    throw refuse('permission-denied', 'editors-only')
  }
  return { uid: auth.uid, email }
}

export function rateLimit(max: number, windowMs: number, now = Date.now) {
  const hits = new Map<string, number[]>()
  return (key: string): boolean => {
    const time = now()
    const recent = (hits.get(key) ?? []).filter((hit) => time - hit < windowMs)
    const allowed = recent.length < max
    if (allowed) recent.push(time)
    hits.set(key, recent)
    return allowed
  }
}
