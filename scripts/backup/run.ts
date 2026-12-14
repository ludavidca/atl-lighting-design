import { readFileSync } from 'node:fs'
import { bucketStore } from '../../functions/src/photos/store.ts'
import { backupOriginals, restoreOriginal } from './photos.ts'

const [folder, flag, id] = process.argv.slice(2)
const bucket = process.env.PHOTO_BUCKET
if (!folder || !bucket || (flag && (flag !== '--restore' || !id))) {
  console.error(
    'Usage: PHOTO_BUCKET=<bucket> node scripts/backup/run.ts <folder> [--restore <photo id>]\n用法：PHOTO_BUCKET=<存储桶> node scripts/backup/run.ts <文件夹> [--restore <照片编号>]',
  )
  process.exit(1)
}
const rc = JSON.parse(readFileSync('.firebaserc', 'utf8')) as { projects: { default: string } }
process.env.GOOGLE_CLOUD_PROJECT ??= rc.projects.default
const store = bucketStore(bucket)

if (id) {
  const outcome = await restoreOriginal(store, folder, id)
  const text = {
    restored: `Restored ${id}; its sizes are made again within a few minutes / 已恢复 ${id}，几分钟内重新生成尺寸`,
    'already-there': `${id} is still in Storage; nothing to do / ${id} 还在存储里，不用恢复`,
    'not-in-backup': `${id} is not in ${folder} / ${folder} 里没有 ${id}`,
  }[outcome]
  console.log(text)
  process.exit(outcome === 'not-in-backup' ? 1 : 0)
}

const { copied, skipped, failed } = await backupOriginals(store, folder)
console.log(
  `${String(copied.length)} copied, ${String(skipped)} already there / 新复制 ${String(copied.length)} 张，已有 ${String(skipped)} 张`,
)
for (const { id: failedId, reason } of failed) {
  console.error(`failed  ${failedId}  ${reason} / 复制失败`)
}
if (failed.length > 0) process.exit(1)
