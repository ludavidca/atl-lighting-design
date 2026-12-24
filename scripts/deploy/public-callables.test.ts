import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const fn = (name: string) => ({
  name: `projects/p/locations/r/functions/${name}`,
  serviceConfig: { service: `projects/p/locations/r/services/${name.toLowerCase()}` },
})
const PUBLIC = { bindings: [{ role: 'roles/run.invoker', members: ['allUsers'] }] }

function run(fails: 'nothing' | 'binding' | 'listing') {
  const dir = mkdtempSync(join(tmpdir(), 'gcloud-'))
  const calls = join(dir, 'calls')
  const list = [
    fn('loadContent'),
    fn('publish'),
    fn('oldAddress'),
    fn('photoUploaded'),
    fn('somethingElse'),
  ]
  writeFileSync(
    join(dir, 'gcloud'),
    `#!/usr/bin/env bash
echo "$*" >> '${calls}'
case "$1 $2" in
  "functions list") ${fails === 'listing' ? 'exit 1' : `echo '${JSON.stringify(list)}'`} ;;
  "run services")
    if [ "$3" = get-iam-policy ]; then [ "$4" = publish ] && echo '${JSON.stringify(PUBLIC)}' || echo '{}'
    else exit ${fails === 'binding' ? '1' : '0'}; fi ;;
esac
`,
  )
  chmodSync(join(dir, 'gcloud'), 0o755)
  const summary = join(dir, 'summary')
  writeFileSync(summary, '')
  const result = spawnSync('bash', ['scripts/deploy/public-callables.sh', 'p'], {
    env: { ...process.env, PATH: `${dir}:${process.env.PATH ?? ''}`, GITHUB_STEP_SUMMARY: summary },
    encoding: 'utf8',
  })
  const added = readFileSync(calls, 'utf8')
    .split('\n')
    .filter((line) => line.includes('add-iam-policy-binding'))
  return { status: result.status, out: result.stdout, added, note: readFileSync(summary, 'utf8') }
}

describe('letting browsers call the public functions', () => {
  it('opens the editor functions and the old-address redirect if they are not open yet, and nothing else', () => {
    const { status, added, note } = run('nothing')
    expect(status).toBe(0)
    expect(note).toBe('')
    expect(added).toHaveLength(2)
    expect(added[0]).toContain('loadcontent')
    expect(added[1]).toContain('oldaddress')
  })

  it('fails with the command to run when the deploy account is refused', () => {
    const { status, out, note } = run('binding')
    expect(status).toBe(1)
    expect(out).toContain(
      'gcloud run services add-iam-policy-binding loadcontent --project p --region r --member=allUsers --role=roles/run.invoker',
    )
    expect(note).toContain('add-iam-policy-binding loadcontent')
    expect(note).toContain('add-iam-policy-binding oldaddress')
  })

  it('leaves a note when the deployed functions cannot be listed', () => {
    const { status, note } = run('listing')
    expect(status).toBe(1)
    expect(note).toContain("The check couldn't run")
  })
})
