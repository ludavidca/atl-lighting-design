import { createServer, type RequestListener } from 'node:http'
import { createRequire } from 'node:module'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { oldAddress } from '../src/redirects/index.ts'

const express = createRequire(import.meta.resolve('firebase-functions'))('express') as () => {
  use: (handler: unknown) => void
} & RequestListener

const app = express()
app.use(oldAddress)
const server = createServer(app)
const get = (path: string) =>
  fetch(`http://127.0.0.1:${String((server.address() as AddressInfo).port)}${path}`, {
    redirect: 'manual',
  })

beforeAll(async () => {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
})
afterAll(() => server.close())

describe('T011-5 old Chinese addresses with a query string', () => {
  it('move permanently to their page', async () => {
    const response = await get('/case-info.php?id=23&from=singlemessage')
    expect(response.status).toBe(301)
    expect(response.headers.get('location')).toBe('/cn/projects/guanyin-altar')
  })

  it('answer 404 for unknown or malformed addresses, cached so repeats cost nothing', async () => {
    for (const path of ['/case-info.php?id=9999', '//', '//x:99999/']) {
      const response = await get(path)
      expect(response.status).toBe(404)
      expect(response.headers.get('cache-control')).toContain('public')
    }
  })
})
