import { setGlobalOptions } from 'firebase-functions'
import { onCall, HttpsError } from 'firebase-functions/https'
import { onObjectFinalized } from 'firebase-functions/storage'
import { ORIGINAL, processEdit, processUpload } from './process.ts'
import { bucketStore } from './store.ts'

setGlobalOptions({ serviceAccount: 'functions-runtime@' })

const heavy = { memory: '2GiB', cpu: 2, timeoutSeconds: 540 } as const

export const photoUploaded = onObjectFinalized(heavy, async (event) => {
  const [, id] = ORIGINAL.exec(event.data.name) ?? []
  if (id) await processUpload(bucketStore(event.data.bucket), id)
})

export const photoEdited = onCall(heavy, async (request) => {
  const token = request.auth?.token
  if (token?.email_verified !== true || token.editor !== true) {
    throw new HttpsError('permission-denied', 'Editors only')
  }
  const outcome = await processEdit(bucketStore(), request.data)
  if (outcome === 'missing') throw new HttpsError('not-found', 'No such photo')
  if (outcome === 'refused') throw new HttpsError('invalid-argument', 'Not a valid edit')
  return { outcome }
})
