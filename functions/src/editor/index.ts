import { logger } from 'firebase-functions'
import {
  onCall,
  HttpsError,
  type CallableOptions,
  type CallableRequest,
} from 'firebase-functions/https'
import { defineSecret } from 'firebase-functions/params'
import type { z } from 'zod'
import {
  loadRequest,
  publishRequest,
  statusRequest,
  versionsRequest,
} from '../../../shared/schema/publish.ts'
import { bucketStore } from '../photos/store.ts'
import { rateLimit, refuse, requireEditor } from './access.ts'
import { github, GithubError, type Repo } from './github.ts'
import { deployStatus, loadVersion, markLive, publish as publishChanges } from './publish.ts'

const githubToken = defineSecret('GITHUB_TOKEN')

const options: CallableOptions = {
  secrets: [githubToken],
  invoker: 'public',
  maxInstances: 1,
  cpu: 1,
  concurrency: 20,
  timeoutSeconds: 120,
  memory: '512MiB',
}

const MINUTE = 60_000
const limits = {
  loadContent: rateLimit(10, MINUTE),
  publish: rateLimit(10, MINUTE),
  publishStatus: rateLimit(30, MINUTE),
  listVersions: rateLimit(10, MINUTE),
}

function repo(): Repo {
  const repository = process.env.GITHUB_REPOSITORY ?? ''
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository)) throw new GithubError('GITHUB_REPOSITORY is not set')
  const api = process.env.FUNCTIONS_EMULATOR === 'true' ? process.env.GITHUB_API_URL : undefined
  return github({ token: githubToken.value(), repository, api })
}

function editorCall<S extends z.ZodType, T>(
  name: keyof typeof limits,
  input: S,
  work: (data: z.infer<S>, repo: Repo) => Promise<T>,
) {
  return onCall(options, async (request: CallableRequest) => {
    const editor = requireEditor(request)
    if (!limits[name](editor.uid)) throw refuse('resource-exhausted', 'too-many-requests')
    const parsed = input.safeParse(request.data)
    if (!parsed.success) throw refuse('invalid-argument', 'invalid-request')
    try {
      return await work(parsed.data, repo())
    } catch (error) {
      if (error instanceof HttpsError) throw error
      logger.error(`${name} failed`, {
        reason: error instanceof GithubError ? error.message : 'unexpected error',
      })
      throw refuse('unavailable', 'publish-failed')
    }
  })
}

const photoReady = async (folder: string) =>
  (await bucketStore().read(`derived/${folder}/meta.json`)) !== undefined

export const loadContent = editorCall('loadContent', loadRequest, async (data, repo) => {
  const snapshot = await loadVersion(repo, data?.commit)
  if (snapshot === 'unknown') throw refuse('invalid-argument', 'invalid-request')
  return snapshot
})

export const listVersions = editorCall('listVersions', versionsRequest, async (_, repo) => {
  const [versions, runs] = await Promise.all([repo.history(), repo.runs()])
  return markLive(versions, runs)
})

export const publish = editorCall('publish', publishRequest, (data, repo) =>
  publishChanges(repo, photoReady, data),
)

export const publishStatus = editorCall('publishStatus', statusRequest, async (data, repo) => ({
  status: deployStatus(data.commit, await repo.runs()),
}))
