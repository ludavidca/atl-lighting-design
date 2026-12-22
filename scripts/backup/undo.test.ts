import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'

it('T016-2 the runbook undo puts content back as it was, as a new commit', () => {
  const repo = mkdtempSync(join(tmpdir(), 'atl-undo-'))
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
      cwd: repo,
      encoding: 'utf8',
    }).trim()
  const file = join(repo, 'content/projects/hall.json')
  mkdirSync(join(repo, 'content/projects'), { recursive: true })
  git('init', '-q', '-b', 'main')
  writeFileSync(file, '{"name":"Hall"}\n')
  git('add', '.')
  git('commit', '-qm', 'Publish')
  writeFileSync(file, '{"name":"Wrong"}\n')
  writeFileSync(join(repo, 'content/projects/extra.json'), '{}\n')
  git('add', '.')
  git('commit', '-qm', 'Publish: bad edit')
  const bad = git('rev-parse', 'HEAD')

  git('revert', '--no-edit', bad)

  expect(readFileSync(file, 'utf8')).toBe('{"name":"Hall"}\n')
  expect(git('ls-files', 'content')).toBe('content/projects/hall.json')
  expect(git('rev-list', '--count', 'HEAD')).toBe('3')
})
