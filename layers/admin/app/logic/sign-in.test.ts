import { afterEach, describe, expect, it, vi } from 'vitest'
import { isEditor, sendFailure, sentWithin } from './sign-in'

describe('sending a sign-in link', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('tells a failed check, an unreachable check and any other failure apart', () => {
    for (const code of [
      'auth/missing-recaptcha-token',
      'auth/invalid-recaptcha-token',
      'auth/invalid-recaptcha-action',
      'auth/recaptcha-not-enabled',
    ])
      expect(sendFailure({ code })).toBe('check')
    expect(sendFailure({ code: 'auth/internal-error' })).toBe('unreachable')
    expect(sendFailure({ code: 'auth/network-request-failed' })).toBe('send')
    expect(sendFailure(new Error('boom'))).toBe('send')
    expect(sendFailure(null)).toBe('send')
  })

  it('gives up on a send that hangs, as an unreachable check', async () => {
    vi.useFakeTimers()
    const hung = sentWithin(() => new Promise(() => undefined), 15_000)
    await vi.advanceTimersByTimeAsync(15_000)
    await expect(hung).resolves.toBe('unreachable')
    await expect(sentWithin(() => Promise.resolve(), 15_000)).resolves.toBe('sent')
    await expect(
      sentWithin(
        () => Promise.reject(Object.assign(new Error(), { code: 'auth/invalid-recaptcha-token' })),
        15_000,
      ),
    ).resolves.toBe('check')
  })

  it('counts as an editor only a verified email that matches the granted one', () => {
    const granted = { editor: true, editorEmail: 'e@example.com' }
    expect(isEditor('E@example.com', true, granted)).toBe(true)
    expect(isEditor('e@example.com', false, granted)).toBe(false)
    expect(isEditor('e@example.com', true, { editor: true })).toBe(false)
    expect(isEditor('other@example.com', true, granted)).toBe(false)
  })
})
