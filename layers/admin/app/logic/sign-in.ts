export type SendFailure = 'send' | 'check'

const ROBOT_CHECK = /^auth\/(invalid-|missing-)?recaptcha-/

export function sendFailure(error: unknown): SendFailure {
  const code = (error as { code?: unknown } | null)?.code
  return typeof code === 'string' && ROBOT_CHECK.test(code) ? 'check' : 'send'
}
