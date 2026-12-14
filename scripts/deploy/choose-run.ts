import { execFileSync } from 'node:child_process'
import { runKind } from './run-kind.ts'

const lastDeployed = process.argv[2] ?? ''

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', stdio: 'pipe' })

const changedSince = (base: string): string[] | undefined => {
  if (!/^[0-9a-f]{40}$/.test(base)) return undefined
  try {
    git('merge-base', '--is-ancestor', base, 'HEAD')
  } catch {
    console.error(`${base} is not in this history, so everything is checked.`)
    return undefined
  }
  return git('diff', '--name-only', '--no-renames', base, 'HEAD').split('\n').filter(Boolean)
}

console.log(runKind(changedSince(lastDeployed)))
