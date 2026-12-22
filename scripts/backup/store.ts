import { Storage } from '@google-cloud/storage'
import type { OriginalStore } from './photos.ts'

const FOLDER = 'originals/'

const alreadyExists = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 412

export function originalStore(projectId: string, bucketName: string): OriginalStore {
  const bucket = new Storage({ projectId }).bucket(bucketName)
  return {
    async list() {
      const [files] = await bucket.getFiles({ prefix: FOLDER })
      return files.map((file) => ({
        id: file.name.slice(FOLDER.length),
        type: file.metadata.contentType ?? 'application/octet-stream',
      }))
    },
    async read(id) {
      const [data] = await bucket.file(`${FOLDER}${id}`).download()
      return data
    },
    async create(id, data, contentType) {
      try {
        await bucket.file(`${FOLDER}${id}`).save(data, {
          contentType,
          resumable: false,
          preconditionOpts: { ifGenerationMatch: 0 },
        })
        return 'restored'
      } catch (error) {
        if (alreadyExists(error)) return 'already-there'
        throw error
      }
    },
  }
}
