import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { readContent } from './content-files.ts'

it('reads content files, skipping Finder files, and refuses links', () => {
  const dir = mkdtempSync(join(tmpdir(), 'atl-content-'))
  mkdirSync(join(dir, 'news'))
  writeFileSync(join(dir, 'order.json'), '{}')
  writeFileSync(join(dir, 'news/a.json'), '[]')
  writeFileSync(join(dir, '.DS_Store'), '')
  expect(readContent(dir)).toEqual({
    kind: 'read',
    files: { 'order.json': '{}', 'news/a.json': '[]' },
  })

  symlinkSync(join(dir, 'order.json'), join(dir, 'link.json'))
  expect(readContent(dir)).toEqual({ kind: 'links', paths: ['link.json'] })
  rmSync(dir, { recursive: true, force: true })
})
