import { computed, effectScope, reactive, ref, shallowRef, watch } from 'vue'
import type { Image, Text } from '../../../../shared/schema/content'
import { MESSAGES } from '../../../../shared/schema/messages'
import { photoFolder } from '../../../../shared/schema/photos'
import { changes, rebase, startDraft, type Draft } from '../logic/draft'
import { editPhoto, updateProject } from '../logic/editing'
import { attachPhoto, editPhotoEverywhere } from '../logic/pages'
import { afterPublish, isWaiting, problems, type Publishing } from '../logic/publishing'
import { restoreDraft } from '../logic/restore'
import {
  isPending,
  photoId,
  restoreJobs,
  screenFiles,
  type Job,
  type Refusal,
} from '../logic/uploads'
import type { Lang } from '../words'
import type { Account, LinkOutcome, PhotoSize, Services } from './firebase'

type Loading = 'loading' | 'ready' | 'failed'

const KEYS = {
  draft: 'atl-editor-draft',
  jobs: 'atl-editor-uploads',
  publishing: 'atl-editor-publishing',
  lang: 'atl-editor-language',
} as const

const POLL_MS = 15_000
const PHOTO_POLL_MS = 2_000
const PHOTO_WAIT_MS = 10 * 60_000
const SAVE_DELAY_MS = 300

function stored<T>(key: string, fallback: T): T {
  try {
    const text = localStorage.getItem(key)
    return text === null ? fallback : (JSON.parse(text) as T)
  } catch {
    return fallback
  }
}

const store = (key: string, value: unknown) => {
  localStorage.setItem(key, JSON.stringify(value))
}

const sleep = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

const services = shallowRef<Services>()
const account = ref<Account | { kind: 'loading' }>({ kind: 'loading' })
const lang = ref<Lang>('cn')
const draft = shallowRef<Draft>()
const loading = ref<Loading>('loading')
const jobs = ref<Job[]>([])
const publishing = ref<Publishing>({ kind: 'idle' })
const online = ref(true)
const urls = reactive(new Map<string, string>())
const files = new Map<string, File>()
let started = false
let saveTimer: ReturnType<typeof setTimeout> | undefined

const found = computed(() => (draft.value ? problems(draft.value) : []))
const pending = computed(() => jobs.value.filter(isPending).length)
const changeCount = computed(() => (draft.value ? changes(draft.value).length : 0))

function setJob(key: string, change: Partial<Job>) {
  jobs.value = jobs.value.map((job) => (job.key === key ? { ...job, ...change } : job))
}

async function load() {
  const api = services.value
  if (!api) return
  loading.value = 'loading'
  try {
    draft.value = rebase(draft.value, await api.loadContent())
    loading.value = 'ready'
  } catch {
    loading.value = draft.value ? 'ready' : 'failed'
  }
}

async function waitForPhoto(folder: string, id: string) {
  const api = services.value
  if (!api) throw new Error('not connected')
  for (let waited = 0; waited < PHOTO_WAIT_MS; waited += PHOTO_POLL_MS) {
    const state = await api.photoState(folder, id)
    if (state.kind !== 'waiting') return state
    await sleep(PHOTO_POLL_MS)
  }
  return { kind: 'waiting' } as const
}

async function runJob(key: string) {
  const api = services.value
  const file = files.get(key)
  const job = jobs.value.find((item) => item.key === key)
  if (!api || !file || !job) return
  setJob(key, { stage: 'uploading', progress: 0 })
  try {
    const id = job.id ?? (await photoId(await file.arrayBuffer()))
    setJob(key, { id })
    if ((await api.photoState(id, id)).kind !== 'ready') {
      await api
        .upload(id, file, (progress) => {
          setJob(key, { progress })
        })
        .catch(async (error: unknown) => {
          if ((await api.photoState(id, id)).kind === 'waiting') throw error
        })
    }
    setJob(key, { stage: 'processing', progress: 100 })
    const state = await waitForPhoto(id, id)
    if (state.kind === 'refused') {
      setJob(key, { stage: 'failed', message: state.message })
      return
    }
    if (state.kind !== 'ready') throw new Error('photo not ready')
    const project = jobs.value.find((item) => item.key === key)?.project ?? job.project
    edit((current) =>
      attachPhoto(current, project, { id, width: state.width, height: state.height }),
    )
    jobs.value = jobs.value.filter((item) => item.key !== key)
    files.delete(key)
  } catch {
    setJob(key, { stage: 'failed' })
  }
}

function edit(change: (current: Draft) => Draft) {
  if (draft.value) draft.value = change(draft.value)
}

async function pollStatus() {
  const api = services.value
  while (api && isWaiting(publishing.value)) {
    const { commit } = publishing.value
    try {
      const status = await api.publishStatus(commit)
      publishing.value = { kind: status, commit }
    } catch {
      return
    }
    if (isWaiting(publishing.value)) await sleep(POLL_MS)
  }
}

async function publishDraft() {
  const api = services.value
  const current = draft.value
  if (!api || !current) return
  publishing.value = { kind: 'sending' }
  try {
    const result = await api.publish({ changes: changes(current) })
    publishing.value = afterPublish(result)
    if (result.outcome === 'published' || result.outcome === 'unchanged') {
      draft.value = startDraft(await api.loadContent())
      void pollStatus()
    }
  } catch (error) {
    const text = (error as { text?: Text }).text
    publishing.value = { kind: 'unreachable', message: text ?? MESSAGES['publish-failed'] }
  }
}

export async function startEditor() {
  if (started) return
  started = true
  lang.value = stored<Lang>(KEYS.lang, 'cn')
  const saved = stored<Draft | null>(KEYS.draft, null)
  draft.value = saved ?? undefined
  jobs.value = restoreJobs(stored<Job[]>(KEYS.jobs, []))
  publishing.value = stored<Publishing>(KEYS.publishing, { kind: 'idle' })
  online.value = navigator.onLine
  addEventListener('online', () => {
    online.value = true
  })
  addEventListener('offline', () => {
    online.value = false
  })
  const saveDraft = () => {
    clearTimeout(saveTimer)
    store(KEYS.draft, draft.value ?? null)
  }
  addEventListener('pagehide', saveDraft)
  effectScope(true).run(() => {
    watch(lang, (value) => {
      store(KEYS.lang, value)
    })
    watch(draft, () => {
      clearTimeout(saveTimer)
      saveTimer = setTimeout(saveDraft, SAVE_DELAY_MS)
    })
    watch(jobs, (value) => {
      store(KEYS.jobs, value)
    })
    watch(publishing, (value) => {
      store(KEYS.publishing, value)
    })
  })

  const { connect } = await import('./firebase')
  const api = await connect()
  services.value = api
  api.watchAccount((next) => {
    const was = account.value.kind
    account.value = next
    if (next.kind === 'editor' && was !== 'editor') {
      void load()
      void pollStatus()
    }
  })
}

export function useEditor() {
  return {
    account,
    lang,
    draft,
    loading,
    jobs,
    publishing,
    online,
    found,
    pending,
    changeCount,
    edit,
    load,
    sendLink: (email: string) => services.value?.sendLink(email, lang.value),
    finishLink: async (href: string, email?: string): Promise<LinkOutcome> =>
      (await services.value?.finishLink(href, email)) ?? 'not-a-link',
    signOut: () => services.value?.signOut(),

    addFiles(project: string, chosen: readonly File[]): Refusal[] {
      const { accepted, refused } = screenFiles(chosen)
      for (const file of accepted) {
        const key = crypto.randomUUID()
        files.set(key, file)
        jobs.value = [
          ...jobs.value,
          { key, project, name: file.name, stage: 'uploading', progress: 0 },
        ]
        void runJob(key)
      }
      return refused
    },
    retry: (key: string) => runJob(key),
    moveJobs(from: string, to: string) {
      jobs.value = jobs.value.map((job) => (job.project === from ? { ...job, project: to } : job))
    },
    canRetry: (key: string) => files.has(key),
    removeJob(key: string) {
      files.delete(key)
      jobs.value = jobs.value.filter((job) => job.key !== key)
    },

    async editPhoto(project: string, image: Image): Promise<Text | undefined> {
      const api = services.value
      if (!api) return MESSAGES['publish-failed']
      try {
        if (image.rotate || image.crop) await api.photoEdited(image)
      } catch {
        return MESSAGES['photo-edit']
      }
      edit((current) => updateProject(current, project, (item) => editPhoto(item, image)))
      return undefined
    },

    async editSharedPhoto(image: Image): Promise<Text | undefined> {
      const api = services.value
      if (!api) return MESSAGES['publish-failed']
      try {
        if (image.rotate || image.crop) await api.photoEdited(image)
      } catch {
        return MESSAGES['photo-edit']
      }
      edit((current) => editPhotoEverywhere(current, image))
      return undefined
    },

    photoUrl(image: Image, size: PhotoSize = 'thumb'): string | undefined {
      const folder = `${photoFolder(image)}:${size}`
      const api = services.value
      if (!urls.has(folder) && api) {
        urls.set(folder, '')
        void api.photoUrl(image, size).then(
          (url) => urls.set(folder, url),
          () => undefined,
        )
      }
      return urls.get(folder) || undefined
    },

    publish: publishDraft,
    async listVersions() {
      return (await services.value?.listVersions()) ?? []
    },
    async prepareRestore(commit: string): Promise<Draft | undefined> {
      const api = services.value
      if (!api) return undefined
      const [now, then] = await Promise.all([api.loadContent(), api.loadContent(commit)])
      return restoreDraft(now, then)
    },
    async restore(prepared: Draft): Promise<'restoring' | 'newer'> {
      draft.value = prepared
      await publishDraft()
      if (publishing.value.kind !== 'conflict') return 'restoring'
      publishing.value = { kind: 'idle' }
      draft.value = startDraft(prepared.base)
      await load()
      return 'newer'
    },
    closePublishing() {
      if (!isWaiting(publishing.value)) publishing.value = { kind: 'idle' }
    },
  }
}
