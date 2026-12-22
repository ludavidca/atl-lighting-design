import { Storage } from '@google-cloud/storage'
import { projectId } from '../lib/photo-source.ts'

interface Listed {
  name: string
  generation: string
  md5: string
}

type Written = 'written' | 'kept'

export interface UploadStore {
  bucket: string
  account(): Promise<string>
  list(prefix: string): Promise<Listed[]>
  write(path: string, data: Buffer, contentType: string, generation: string): Promise<Written>
}

const preconditionFailed = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 412

export function bucketUploadStore(name: string): UploadStore {
  const storage = new Storage({ projectId: projectId() })
  const bucket = storage.bucket(name)
  return {
    bucket: name,
    async account() {
      const credentials = await storage.authClient.getCredentials()
      if (credentials.client_email) return credentials.client_email
      const token = await storage.authClient.getAccessToken()
      const response = await fetch('https://oauth2.googleapis.com/tokeninfo', {
        method: 'POST',
        body: new URLSearchParams({ access_token: token ?? '' }),
      })
      const info = (await response.json()) as { email?: string }
      return info.email ?? 'unknown account'
    },
    async list(prefix) {
      const [files] = await bucket.getFiles({ prefix })
      return files.map((file) => ({
        name: file.name,
        generation: String(file.metadata.generation ?? ''),
        md5: file.metadata.md5Hash ?? '',
      }))
    },
    async write(path, data, contentType, generation) {
      try {
        await bucket.file(path).save(data, {
          contentType,
          resumable: false,
          preconditionOpts: { ifGenerationMatch: Number(generation) },
        })
        return 'written'
      } catch (error) {
        if (preconditionFailed(error)) return 'kept'
        throw error
      }
    },
  }
}
