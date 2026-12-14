import { getApps, initializeApp } from 'firebase-admin/app'
import { getStorage } from 'firebase-admin/storage'

export interface PhotoStore {
  read(path: string): Promise<Buffer | undefined>
  write(path: string, data: Buffer, contentType: string): Promise<void>
  list(prefix: string): Promise<string[]>
  remove(path: string): Promise<void>
}

export function bucketStore(bucketName?: string): PhotoStore {
  const app = getApps()[0] ?? initializeApp()
  const bucket = getStorage(app).bucket(bucketName)
  return {
    async read(path) {
      const file = bucket.file(path)
      const [exists] = await file.exists()
      if (!exists) return undefined
      const [data] = await file.download()
      return data
    },
    async write(path, data, contentType) {
      await bucket.file(path).save(data, { contentType, resumable: false })
    },
    async remove(path) {
      await bucket.file(path).delete({ ignoreNotFound: true })
    },
    async list(prefix) {
      const [files] = await bucket.getFiles({ prefix })
      return files.map((file) => file.name)
    },
  }
}
