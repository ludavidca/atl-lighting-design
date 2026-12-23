import { onCall } from 'firebase-functions/https'
import { onObjectFinalized } from 'firebase-functions/storage'
import { refuse, requireEditor } from '../editor/access.ts'
import { ORIGINAL, processEdit, processUpload } from './process.ts'
import { bucketStore } from './store.ts'

const heavy = { memory: '2GiB', cpu: 2, timeoutSeconds: 540, concurrency: 1 } as const

export const photoUploaded = onObjectFinalized({ ...heavy, retry: true }, async (event) => {
  const [, id] = ORIGINAL.exec(event.data.name) ?? []
  if (id) await processUpload(bucketStore(event.data.bucket), id)
})

export const photoEdited = onCall({ ...heavy, invoker: 'public' }, async (request) => {
  requireEditor(request)
  const outcome = await processEdit(bucketStore(), request.data)
  if (outcome === 'missing') throw refuse('not-found', 'unknown-photo')
  if (outcome === 'refused') throw refuse('invalid-argument', 'photo-edit')
  return { outcome }
})
