import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Storage } from '@google-cloud/storage'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { photoStore, projectId } from './photo-source.ts'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('photo source', () => {
  it('reads the project from the environment, else from .firebaserc', () => {
    const rc = join(mkdtempSync(join(tmpdir(), 'rc-')), '.firebaserc')
    writeFileSync(rc, JSON.stringify({ projects: { default: 'from-file' } }))
    expect(projectId({}, rc)).toBe('from-file')
    expect(projectId({ GCLOUD_PROJECT: 'from-env' }, rc)).toBe('from-env')
  })

  it('names the project, so workload identity credentials never ask Resource Manager for it', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'wif-'))
    const keyFilename = join(folder, 'credentials.json')
    const credentials = {
      type: 'external_account',
      audience:
        '//iam.googleapis.com/projects/0/locations/global/workloadIdentityPools/p/providers/p',
      subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
      token_url: 'http://127.0.0.1:9/token',
      credential_source: { file: join(folder, 'token') },
    }
    writeFileSync(keyFilename, JSON.stringify(credentials))
    vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', keyFilename)
    vi.stubEnv('PHOTO_BUCKET', 'photos')
    vi.stubEnv('FIREBASE_STORAGE_EMULATOR_HOST', undefined)
    vi.stubEnv('GOOGLE_CLOUD_PROJECT', undefined)
    vi.stubEnv('GCLOUD_PROJECT', undefined)

    expect(photoStore()).toBeDefined()
    const rc = JSON.parse(readFileSync('.firebaserc', 'utf8')) as { projects: { default: string } }
    await expect(new Storage().authClient.getProjectId()).resolves.toBe(rc.projects.default)
  })
})
