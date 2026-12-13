import { bucketStore, type PhotoStore } from '../../functions/src/photos/store.ts'

const BUCKET = process.env.PHOTO_BUCKET ?? 'atl-lighting-design-v2.firebasestorage.app'

export function photoStore(): PhotoStore | undefined {
  const { FIREBASE_STORAGE_EMULATOR_HOST, GOOGLE_APPLICATION_CREDENTIALS } = process.env
  if (!FIREBASE_STORAGE_EMULATOR_HOST && !GOOGLE_APPLICATION_CREDENTIALS) return undefined
  return bucketStore(BUCKET)
}
