import { z } from 'zod'
import { slug } from './content.ts'
import { byteLength, LIMITS, SINGLE_FILES, type Problem } from './validate.ts'

const MAX_CHANGES = 200
const MAX_PUBLISH_BYTES = 4_000_000

const FOLDER_FILE = /^(projects|news)\/(.+)\.json$/

function isContentFile(path: string): boolean {
  if ((SINGLE_FILES as readonly string[]).includes(path)) return true
  const name = FOLDER_FILE.exec(path)?.[2]
  return name !== undefined && slug.safeParse(name).success
}

const commit = z.string().regex(/^[0-9a-f]{64}$/)

const change = z.strictObject({
  path: z.string().max(200).refine(isContentFile, { error: 'unknown-file' }),
  version: commit.nullable(),
  text: z
    .string()
    .refine((text) => byteLength(text) <= LIMITS.fileBytes, { error: 'too-large' })
    .nullable(),
})

export const publishRequest = z.strictObject({
  base: commit.optional(),
  changes: z
    .array(change)
    .min(1)
    .max(MAX_CHANGES)
    .refine((changes) => new Set(changes.map(({ path }) => path)).size === changes.length, {
      error: 'duplicate',
    })
    .refine(
      (changes) =>
        changes.reduce((sum, { text }) => sum + (text === null ? 0 : byteLength(text)), 0) <=
        MAX_PUBLISH_BYTES,
      { error: 'too-many-files' },
    ),
})

export type PublishRequest = z.infer<typeof publishRequest>

export const statusRequest = z.strictObject({ commit })

export const loadRequest = z.union([z.null(), z.strictObject({ commit: commit.optional() })])

export const versionsRequest = z.union([z.null(), z.strictObject({})])

export interface Version {
  commit: string
  at: string
  message: string
}

export type ListedVersion = Version & { live: boolean }

export interface ContentFile {
  version: string
  text: string
}

export interface ContentSnapshot {
  commit: string
  files: Record<string, ContentFile>
}

export type PublishResult =
  | { outcome: 'published' | 'unchanged'; commit: string }
  | { outcome: 'changed-elsewhere'; files: string[] }
  | { outcome: 'invalid'; errors: Problem[] }

export type PublishStatus = 'saved' | 'checking' | 'building' | 'going-live' | 'live' | 'failed'

export interface DeployProgress {
  status: PublishStatus
  usual?: number
}
