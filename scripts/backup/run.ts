import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { backupOriginals, restoreOriginal } from './photos.ts'
import { originalStore } from './store.ts'

const [folder, flag, id] = process.argv.slice(2)
const bucket = process.env.PHOTO_BUCKET
if (!folder || !bucket || (flag && (flag !== '--restore' || !id))) {
  console.error(
    'Usage: PHOTO_BUCKET=<bucket> npm run backup -- <folder> [--restore <photo id>]\n用法：PHOTO_BUCKET=<存储桶> npm run backup -- <文件夹> [--restore <照片编号>]',
  )
  process.exit(1)
}
const { projects } = z
  .object({ projects: z.object({ default: z.string() }) })
  .parse(JSON.parse(readFileSync('.firebaserc', 'utf8')))
const project = process.env.PROJECT ?? projects.default
console.log(`Project / 项目: ${project}\nBucket / 存储桶: ${bucket}`)
const store = originalStore(project, bucket)

if (id) {
  const outcome = await restoreOriginal(store, folder, id)
  const text = {
    restored: `Restored ${id}; its sizes are made again within a few minutes / 已恢复 ${id}，几分钟内重新生成尺寸`,
    'already-there': `${id} is still in Storage; nothing to do / ${id} 还在存储里，不用恢复`,
    'not-in-backup': `${folder} has no copy of ${id} listed in checksums.json / ${folder} 的 checksums.json 里没有 ${id}`,
    missing: `The copy of ${id} is missing from ${folder}; nothing was restored / ${folder} 里的 ${id} 不见了，没有恢复`,
    damaged: `The copy of ${id} in ${folder} is damaged; nothing was restored / ${folder} 里的 ${id} 已损坏，没有恢复`,
  }[outcome]
  console.log(text)
  process.exit(outcome === 'restored' || outcome === 'already-there' ? 0 : 1)
}

const { copied, skipped, failed } = await backupOriginals(store, folder)
console.log(
  `${String(copied.length)} copied, ${String(skipped)} already there / 新复制 ${String(copied.length)} 张，已有 ${String(skipped)} 张`,
)
for (const { id: failedId, reason } of failed) {
  console.error(`Failed / 失败  ${failedId}  ${reason}`)
}
if (failed.length > 0) process.exit(1)
