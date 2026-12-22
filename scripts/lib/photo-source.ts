import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { bucketStore, type PhotoStore } from '../../functions/src/photos/store.ts'

const firebaserc = z.object({ projects: z.object({ default: z.string().min(1) }) })

export function projectId(env: NodeJS.ProcessEnv = process.env, rc = '.firebaserc'): string {
  return (
    env.GOOGLE_CLOUD_PROJECT ??
    env.GCLOUD_PROJECT ??
    firebaserc.parse(JSON.parse(readFileSync(rc, 'utf8'))).projects.default
  )
}

export function photoStore(): PhotoStore | undefined {
  const { FIREBASE_STORAGE_EMULATOR_HOST, GOOGLE_APPLICATION_CREDENTIALS, PHOTO_BUCKET } =
    process.env
  if (!FIREBASE_STORAGE_EMULATOR_HOST && !GOOGLE_APPLICATION_CREDENTIALS) return undefined
  if (!PHOTO_BUCKET) throw new Error('Set PHOTO_BUCKET to the Storage bucket that holds photos')
  process.env.GOOGLE_CLOUD_PROJECT = projectId()
  return bucketStore(PHOTO_BUCKET)
}
