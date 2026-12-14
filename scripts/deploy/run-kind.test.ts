import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { runKind } from './run-kind.ts'

describe('runKind', () => {
  it('takes the short run only when every changed file is under content/', () => {
    expect(runKind(['content/projects/a.json', 'content/news/b.json'])).toBe('content')
    expect(runKind(['content/projects/a.json', 'package.json'])).toBe('full')
    expect(runKind(['i18n/locales/en.json'])).toBe('full')
    expect(runKind(['content.json'])).toBe('full')
    expect(runKind([])).toBe('full')
    expect(runKind(undefined)).toBe('full')
  })
})

describe('choose-run', () => {
  const script = join(import.meta.dirname, 'choose-run.ts')
  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
  const commit = (cwd: string, file: string) => {
    mkdirSync(join(cwd, file, '..'), { recursive: true })
    writeFileSync(join(cwd, file), file)
    git(cwd, 'add', '.')
    git(
      cwd,
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@t',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '-qm',
      file,
    )
    return git(cwd, 'rev-parse', 'HEAD')
  }
  const choose = (cwd: string, base?: string) =>
    execFileSync('node', [script, ...(base ? [base] : [])], { cwd, encoding: 'utf8' }).trim()

  it('T004-4 counts every change since the last successful deploy, not just the latest commit', () => {
    const repo = mkdtempSync(join(tmpdir(), 'run-kind-'))
    git(repo, 'init', '-q')
    const deployed = commit(repo, 'content/a.json')
    commit(repo, 'app/pages/index.vue')
    const publish = commit(repo, 'content/b.json')

    expect(choose(repo, deployed)).toBe('full')
    expect(choose(repo, git(repo, 'rev-parse', `${publish}~1`))).toBe('content')
    expect(choose(repo)).toBe('full')
    expect(choose(repo, '--output=x')).toBe('full')
  })
})
