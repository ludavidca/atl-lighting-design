import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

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
  let folder = ''
  const copy = () => {
    folder = mkdtempSync(join(tmpdir(), 'atl-content-'))
    cpSync('content/_samples', folder, { recursive: true })
    return folder
  }
  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it('passes the samples and lists their warnings', () => {
    const { code, out } = run('content/_samples')
    expect(code).toBe(0)
    expect(out).toContain('0 errors, 2 warnings')
  })

  it('fails a broken copy, naming file and field in both languages', () => {
    const broken = copy()
    writeFileSync(
      join(broken, 'pages/site.json'),
      '{ "tabTitle": { "en": "ATL" }, "footer": { "en": "©", "cn": "©" } }',
    )
    const { code, out } = run(broken)
    expect(code).toBe(1)
    expect(out).toContain('error  pages/site.json  tabTitle.cn  Required / 必填')
  })

  it('ignores Finder .DS_Store files', () => {
    const content = copy()
    writeFileSync(join(content, '.DS_Store'), 'x')
    writeFileSync(join(content, 'projects/.DS_Store'), 'x')
    const { code, out } = run(content)
    expect(code).toBe(0)
    expect(out).not.toContain('.DS_Store')
  })

  it('reports other hidden and underscore files instead of skipping them', () => {
    const broken = copy()
    writeFileSync(join(broken, 'projects/.gitkeep'), '')
    mkdirSync(join(broken, 'projects/_drafts'))
    writeFileSync(join(broken, 'projects/_drafts/x.json'), '{}')
    const { code, out } = run(broken)
    expect(code).toBe(1)
    expect(out).toContain('error  projects/.gitkeep')
    expect(out).toContain('error  projects/_drafts/x.json')
  })

  it('skips only a top-level _samples folder, and says so', () => {
    const content = copy()
    cpSync('content/_samples', join(content, '_samples'), { recursive: true })
    const { code, out } = run(content)
    expect(code).toBe(0)
    expect(out).toContain('skipped  _samples')
  })

  it('fails on a symbolic link', () => {
    const linked = copy()
    rmSync(join(linked, 'pages/site.json'))
    symlinkSync('/etc/hosts', join(linked, 'pages/site.json'))
    const { code, out } = run(linked)
    expect(code).toBe(1)
    expect(out).toContain('pages/site.json')
    expect(out).toContain('symbolic link')
  })
})
