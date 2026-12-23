import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const fn = (name: string, callable = true) => ({
  name: `projects/p/locations/r/functions/${name}`,
  labels: callable ? { 'deployment-callable': 'true' } : {},
  serviceConfig: { service: `projects/p/locations/r/services/${name.toLowerCase()}` },
})
const PUBLIC = { bindings: [{ role: 'roles/run.invoker', members: ['allUsers'] }] }

function run(refused: boolean) {
  const dir = mkdtempSync(join(tmpdir(), 'gcloud-'))
  const calls = join(dir, 'calls')
  const list = [fn('loadContent'), fn('publish'), fn('photoUploaded', false), fn('somethingElse')]
  writeFileSync(
    join(dir, 'gcloud'),
    `#!/usr/bin/env bash
echo "$*" >> '${calls}'
case "$1 $2" in
  "functions list") echo '${JSON.stringify(list)}' ;;
  "run services")
    if [ "$3" = get-iam-policy ]; then [ "$4" = publish ] && echo '${JSON.stringify(PUBLIC)}' || echo '{}'
    else exit ${refused ? '1' : '0'}; fi ;;
esac
`,
  )
  chmodSync(join(dir, 'gcloud'), 0o755)
  const result = spawnSync('bash', ['scripts/deploy/public-callables.sh', 'p'], {
    env: { ...process.env, PATH: `${dir}:${process.env.PATH ?? ''}`, GITHUB_STEP_SUMMARY: '' },
    encoding: 'utf8',
  })
  const added = readFileSync(calls, 'utf8')
    .split('\n')
    .filter((line) => line.includes('add-iam-policy-binding'))
  return { status: result.status, out: result.stdout, added }
}

describe('letting browsers call the editor functions', () => {
  it('opens only this repository callables that are not open yet', () => {
    const { status, added } = run(false)
    expect(status).toBe(0)
    expect(added).toHaveLength(1)
    expect(added[0]).toContain('loadcontent')
  })

  it('fails with the command to run when the deploy account is refused', () => {
    const { status, out } = run(true)
    expect(status).toBe(1)
    expect(out).toContain(
      'gcloud run services add-iam-policy-binding loadcontent --project p --region r --member=allUsers --role=roles/run.invoker',
    )
  })
})
