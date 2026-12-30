import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const RUNTIME = 'functions-runtime@p.iam.gserviceaccount.com'
const FUNCTIONS = [
  {
    name: 'projects/p/locations/r/functions/publish',
    serviceConfig: { service: 'projects/p/locations/r/services/publish' },
  },
  {
    name: 'projects/p/locations/r/functions/photoUploaded',
    eventTrigger: { serviceAccountEmail: RUNTIME },
    serviceConfig: { service: 'projects/p/locations/r/services/photouploaded' },
  },
]
const CORS = [
  {
    origin: ['https://p.web.app', 'https://p.firebaseapp.com'],
    method: ['GET'],
    maxAgeSeconds: 3600,
  },
]

function run(
  script: string,
  args: string[],
  refuse: boolean,
  { bucket = {}, policy = {} }: { bucket?: object | null; policy?: object } = {},
) {
  const summary = join(mkdtempSync(join(tmpdir(), 'summary-')), 'summary')
  writeFileSync(summary, '')
  const dir = mkdtempSync(join(tmpdir(), 'gcloud-'))
  const calls = join(dir, 'calls')
  writeFileSync(calls, '')
  writeFileSync(
    join(dir, 'gcloud'),
    `#!/usr/bin/env bash
echo "$*" >> '${calls}'
for a in "$@"; do case "$a" in --cors-file=*) cp "\${a#--cors-file=}" '${dir}/applied' ;; esac; done
case "$1 $2 $3" in
  "functions list "*) echo '${JSON.stringify(FUNCTIONS)}' ;;
  "run services get-iam-policy") echo '${JSON.stringify(policy)}' ;;
  "storage buckets describe") ${bucket === null ? 'exit 1' : `echo '${JSON.stringify(bucket)}'`} ;;
  *) exit ${refuse ? '1' : '0'} ;;
esac
`,
  )
  chmodSync(join(dir, 'gcloud'), 0o755)
  const result = spawnSync('bash', [script, ...args], {
    env: { ...process.env, PATH: `${dir}:${process.env.PATH ?? ''}`, GITHUB_STEP_SUMMARY: summary },
    encoding: 'utf8',
  })
  const writes = readFileSync(calls, 'utf8')
    .split('\n')
    .filter((line) => / (add-iam-policy-binding|update) /.test(line))
  const applied = existsSync(join(dir, 'applied'))
    ? readFileSync(join(dir, 'applied'), 'utf8')
    : undefined
  return {
    status: result.status,
    out: result.stdout,
    writes,
    applied,
    note: readFileSync(summary, 'utf8'),
  }
}

describe('letting Storage events reach their functions', () => {
  it("grants the trigger's account the invoker role on event functions, only when missing", () => {
    const missing = run('scripts/deploy/trigger-invokers.sh', ['p'], false)
    expect(missing.status).toBe(0)
    expect(missing.writes).toHaveLength(1)
    expect(missing.writes[0]).toContain(
      `photouploaded --project p --region r --member=serviceAccount:${RUNTIME}`,
    )
    const present = run('scripts/deploy/trigger-invokers.sh', ['p'], false, {
      policy: { bindings: [{ role: 'roles/run.invoker', members: [`serviceAccount:${RUNTIME}`] }] },
    })
    expect(present.status).toBe(0)
    expect(present.writes).toHaveLength(0)
  })

  it('fails with the command for an owner when the deploy account is refused', () => {
    const { status, out } = run('scripts/deploy/trigger-invokers.sh', ['p'], true)
    expect(status).toBe(1)
    expect(out).toContain(
      `gcloud run services add-iam-policy-binding photouploaded --project p --region r --member=serviceAccount:${RUNTIME} --role=roles/run.invoker`,
    )
  })
})

describe('letting the editor read the photo bucket', () => {
  it("sets GET from the project's Hosting addresses when the bucket differs", () => {
    const { status, applied } = run('scripts/deploy/storage-cors.sh', ['p', 'b'], false)
    expect(status).toBe(0)
    expect(JSON.parse(applied ?? 'null')).toEqual(CORS)
  })

  it('changes nothing when the bucket already matches', () => {
    const { status, writes } = run('scripts/deploy/storage-cors.sh', ['p', 'b'], true, {
      bucket: { cors_config: CORS },
    })
    expect(status).toBe(0)
    expect(writes).toHaveLength(0)
  })

  it('fails with the command for an owner when the bucket cannot be read or updated', () => {
    for (const bucket of [{}, null]) {
      const { status, note } = run('scripts/deploy/storage-cors.sh', ['p', 'b'], true, { bucket })
      expect(status).toBe(1)
      expect(note).toContain('scripts/deploy/storage-cors.sh p b')
    }
  })
})
