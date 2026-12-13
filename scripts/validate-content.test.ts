import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

const run = (folder: string) => {
  try {
    const out = execFileSync('node', ['scripts/validate-content.ts', folder], {
      encoding: 'utf8',
      stdio: 'pipe',
    })
    return { code: 0, out }
  } catch (error) {
    const failed = error as { status: number; stderr: string; stdout: string }
    return { code: failed.status, out: failed.stderr + failed.stdout }
  }
}

describe('T002-1 npm run validate', () => {
  const broken = mkdtempSync(join(tmpdir(), 'atl-content-'))
  afterAll(() => rmSync(broken, { recursive: true, force: true }))

  it('passes the samples and lists their warnings', () => {
    const { code, out } = run('content/_samples')
    expect(code).toBe(0)
    expect(out).toContain('0 errors, 2 warnings')
  })

  it('fails a broken copy, naming file and field in both languages', () => {
    cpSync('content/_samples', broken, { recursive: true })
    writeFileSync(join(broken, '.DS_Store'), 'x')
    writeFileSync(
      join(broken, 'pages/site.json'),
      '{ "tabTitle": { "en": "ATL" }, "footer": { "en": "©", "cn": "©" } }',
    )
    const { code, out } = run(broken)
    expect(code).toBe(1)
    expect(out).toContain('error  pages/site.json  tabTitle.cn  Required / 必填')
    expect(out).not.toContain('.DS_Store')
  })
})
