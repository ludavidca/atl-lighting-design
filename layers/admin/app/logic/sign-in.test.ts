import { describe, expect, it } from 'vitest'
import { sendFailure } from './sign-in'

describe('sendFailure', () => {
  it('tells a failed robot check apart from any other failure', () => {
    for (const code of [
      'auth/missing-recaptcha-token',
      'auth/invalid-recaptcha-token',
      'auth/invalid-recaptcha-action',
      'auth/recaptcha-not-enabled',
    ])
      expect(sendFailure({ code })).toBe('check')
    expect(sendFailure({ code: 'auth/network-request-failed' })).toBe('send')
    expect(sendFailure(new Error('boom'))).toBe('send')
    expect(sendFailure(null)).toBe('send')
  })
})
