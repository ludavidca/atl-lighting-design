import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const run = (folder: string) => {
  try {
    return {
      code: 0,
      out: execFileSync('node', ['scripts/validate-content.ts', folder], {
        encoding: 'utf8',
        stdio: 'pipe',
      }),
    }
  } catch (error) {
    const failed = error as { status: number; stderr: string; stdout: string }
    return { code: failed.status, out: failed.stderr + failed.stdout }
  }
}

describe('T002-1 npm run validate', () => {
  let folder = ''
  const copy = () => {
    folder = mkdtempSync(join(tmpdir(), 'atl-content-'))
    cpSync('tests/fixtures/content', folder, { recursive: true })
    writeFileSync(join(folder, '.DS_Store'), 'x')
    return folder
  }
  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it('passes valid content, listing warnings and ignoring .DS_Store', () => {
    const { code, out } = run(copy())
    expect(code).toBe(0)
    expect(out).toContain('0 errors, 2 warnings')
  })

  it('fails broken content, naming file and field in both languages', () => {
    const broken = copy()
    writeFileSync(
      join(broken, 'pages/site.json'),
      '{ "tabTitle": { "en": "ATL" }, "footer": { "en": "©", "cn": "©" } }',
    )
    const { code, out } = run(broken)
    expect(code).toBe(1)
    expect(out).toContain('error  pages/site.json  tabTitle.cn  Required / 必填')
  })

  it('fails on a symbolic link', () => {
    const linked = copy()
    symlinkSync('/etc/hosts', join(linked, 'pages/extra.json'))
    const { code, out } = run(linked)
    expect(code).toBe(1)
    expect(out).toContain('pages/extra.json  Content must not be a symbolic link')
  })
})
