import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, expect, it, vi } from 'vitest'
import { originalStore } from './store.ts'

afterEach(() => {
  vi.unstubAllEnvs()
})

it('creates a photo with its type, and leaves an existing one alone', async () => {
  const seen = { url: '', body: '' }
  const server = createServer((request, response) => {
    seen.url = request.url ?? ''
    request.on('data', (chunk: Buffer) => (seen.body += chunk.toString()))
    request.on('end', () => {
      response.writeHead(412, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ error: { code: 412, message: 'Precondition Failed' } }))
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  vi.stubEnv('STORAGE_EMULATOR_HOST', `http://127.0.0.1:${String(port)}`)

  const outcome = await originalStore('demo', 'photos').create('a1', Buffer.from('x'), 'image/png')
  server.close()

  expect(outcome).toBe('already-there')
  expect(new URL(seen.url, 'http://x').searchParams.get('ifGenerationMatch')).toBe('0')
  expect(seen.body).toContain('image/png')
})
