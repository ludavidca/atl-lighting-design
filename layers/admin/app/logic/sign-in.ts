export type SendFailure = 'send' | 'check' | 'unreachable'

const FAILED_CHECK = /^auth\/(invalid-|missing-)?recaptcha-/
const UNREACHABLE = 'auth/internal-error'

export function sendFailure(error: unknown): SendFailure {
  const code = (error as { code?: unknown } | null)?.code
  if (typeof code !== 'string') return 'send'
  if (FAILED_CHECK.test(code)) return 'check'
  return code === UNREACHABLE ? 'unreachable' : 'send'
}

export async function sentWithin(send: () => Promise<void>, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<'unreachable'>((done) => {
    timer = setTimeout(() => {
      done('unreachable')
    }, ms)
  })
  try {
    return await Promise.race([send().then(() => 'sent' as const), late])
  } catch (error) {
    return sendFailure(error)
  } finally {
    clearTimeout(timer)
  }
}

export const isEditor = (email: string, verified: boolean, claims: Record<string, unknown>) =>
  verified && claims.editor === true && claims.editorEmail === email.toLowerCase()
