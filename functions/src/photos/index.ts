import { setGlobalOptions } from 'firebase-functions'
import { onCall, HttpsError } from 'firebase-functions/https'
import { onObjectFinalized } from 'firebase-functions/storage'
import { MESSAGES, type MessageKey } from '../../../shared/schema/messages.ts'
import { ORIGINAL, processEdit, processUpload } from './process.ts'
import { bucketStore } from './store.ts'

setGlobalOptions({ serviceAccount: 'functions-runtime@' })

const heavy = { memory: '2GiB', cpu: 2, timeoutSeconds: 540, concurrency: 1 } as const

const refuse = (code: 'permission-denied' | 'not-found' | 'invalid-argument', key: MessageKey) =>
  new HttpsError(code, MESSAGES[key].en, MESSAGES[key])

export const photoUploaded = onObjectFinalized({ ...heavy, retry: true }, async (event) => {
  const [, id] = ORIGINAL.exec(event.data.name) ?? []
  if (id) await processUpload(bucketStore(event.data.bucket), id)
})

export const photoEdited = onCall(heavy, async (request) => {
  const token = request.auth?.token
  if (token?.email_verified !== true || token.editor !== true) {
    throw refuse('permission-denied', 'editors-only')
  }
  const outcome = await processEdit(bucketStore(), request.data)
  if (outcome === 'missing') throw refuse('not-found', 'unknown-photo')
  if (outcome === 'refused') throw refuse('invalid-argument', 'photo-edit')
  return { outcome }
})
