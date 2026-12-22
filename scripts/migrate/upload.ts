import { parseArgs } from 'node:util'
import { uploadPhotos } from './bucket.ts'
import { bucketUploadStore } from './upload-store.ts'

const { values } = parseArgs({
  options: {
    from: { type: 'string', default: '.cache/migrate/upload' },
    apply: { type: 'boolean', default: false },
    overwrite: { type: 'boolean', default: false },
  },
})

const bucket = process.env.PHOTO_BUCKET
if (!bucket) {
  console.error('Set PHOTO_BUCKET to the photo bucket')
  process.exit(1)
}

try {
  const store = bucketUploadStore(bucket)
  console.log(`Bucket ${store.bucket}, signed in as ${await store.account()}`)
  const result = await uploadPhotos(store, values.from, {
    apply: values.apply,
    overwrite: values.overwrite,
  })
  for (const path of result.add) console.log(`add      ${path}`)
  for (const path of result.changed) console.log(`changed  ${path}`)
  for (const path of result.kept) console.log(`kept     ${path}  (changed in the bucket meanwhile)`)
  console.log(
    `${String(result.add.length)} new, ${String(result.changed.length)} changed, ${String(result.same.length)} already the same.`,
  )
  if (values.apply) {
    console.log(
      `Uploaded ${String(result.written.length)}; left ${String(result.kept.length)} as they were.`,
    )
    if (result.changed.length > 0 && !values.overwrite)
      console.log('Changed files were left alone; pass --overwrite to replace them.')
  } else {
    console.log(
      'Dry run: nothing was written. Pass --apply to upload new files, and --overwrite as well to replace changed ones.',
    )
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
}
