import { bucketStore, type PhotoStore } from '../../functions/src/photos/store.ts'

export function photoStore(): PhotoStore | undefined {
  const { FIREBASE_STORAGE_EMULATOR_HOST, GOOGLE_APPLICATION_CREDENTIALS, PHOTO_BUCKET } =
    process.env
  if (!FIREBASE_STORAGE_EMULATOR_HOST && !GOOGLE_APPLICATION_CREDENTIALS) return undefined
  if (!PHOTO_BUCKET) throw new Error('Set PHOTO_BUCKET to the Storage bucket that holds photos')
  return bucketStore(PHOTO_BUCKET)
}
