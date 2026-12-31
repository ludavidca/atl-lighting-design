import { computed, effectScope, reactive, ref, shallowRef, watch } from 'vue'
import type { Image, Text } from '../../../../shared/schema/content'
import { MESSAGES } from '../../../../shared/schema/messages'
import type {
  ContentSnapshot,
  PublishRequest,
  PublishResult,
} from '../../../../shared/schema/publish'
import { photoFolder, pixelProblem } from '../../../../shared/schema/photos'
import {
  alike,
  changes,
  draftSnapshot,
  keepLaterEdits,
  rebase,
  startDraft,
  undoEdit,
  type Draft,
} from '../logic/draft'
import { previewImages, type PreviewInput, type PreviewPage } from '../logic/preview'
import { editPhoto, findProject, renameProject, updateProject } from '../logic/editing'
import { attachPhoto, editPhotoEverywhere, targetFile } from '../logic/pages'
import {
  afterPublish,
  changeLines,
  isWaiting,
  problems,
  type ChangeLine,
  type Publishing,
} from '../logic/publishing'
import { discardLine } from '../logic/discard'
import { landedIn, restoreDraft } from '../logic/restore'
import {
  isPending,
  photoId,
  restoreJobs,
  screenFiles,
  type Job,
  type NotAdded,
} from '../logic/uploads'
import type { PreviewView } from '../screens'
import { words, type Lang, type WordKey } from '../words'
import type { Account, LinkOutcome, PhotoSize, Services } from './firebase'

type Loading = 'loading' | 'ready' | 'failed'

interface SavedDraft {
  owner: string
  draft: Draft
}

const KEYS = {
  draft: 'atl-editor-draft',
  jobs: 'atl-editor-uploads',
  publishing: 'atl-editor-publishing',
  lang: 'atl-editor-language',
  preview: 'atl-editor-preview',
  following: 'atl-editor-following',
} as const

const POLL_MS = 15_000
const SLOW_POLL_MS = 60_000
const STATUS_TRIES = 4
const PHOTO_POLL_MS = 2_000
const PHOTO_WAIT_MS = 10 * 60_000
const SAVE_DELAY_MS = 300
const UNDO_MS = 8_000

function forget(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    return
  }
}

function stored<T>(key: string, fallback: T): T {
  try {
    const text = localStorage.getItem(key)
    return text === null ? fallback : (JSON.parse(text) as T)
  } catch {
    return fallback
  }
}

const store = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    return
  }
}

const sleep = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

const services = shallowRef<Services>()
const account = ref<Account | { kind: 'loading' } | { kind: 'unavailable' }>({ kind: 'loading' })
const lang = ref<Lang>('cn')
const draft = shallowRef<Draft>()
const loading = ref<Loading>('loading')
const jobs = ref<Job[]>([])
const notAdded = ref<NotAdded[]>([])
const publishing = ref<Publishing>({ kind: 'idle' })
const online = ref(true)
const urls = reactive(new Map<string, string>())
const files = new Map<string, File>()
let started = false
let saveTimer: ReturnType<typeof setTimeout> | undefined

const found = computed(() => (draft.value ? problems(draft.value) : []))
const pending = computed(() => jobs.value.filter(isPending).length)
const changeCount = computed(() => (draft.value ? changeLines(draft.value).length : 0))

function setJob(key: string, change: Partial<Job>) {
  jobs.value = jobs.value.map((job) => (job.key === key ? { ...job, ...change } : job))
}

function moveJobs(from: string, to: string) {
  jobs.value = jobs.value.map((job) => (job.project === from ? { ...job, project: to } : job))
}

let latestLoad = 0
let latest: ContentSnapshot | undefined
async function freshContent(api: Services) {
  const run = ++latestLoad
  const fresh = await api.loadContent()
  if (run !== latestLoad) return undefined
  latest = fresh
  return fresh
}

function dropJobs(keep: (job: Job) => boolean) {
  for (const job of jobs.value) if (!keep(job)) files.delete(job.key)
  jobs.value = jobs.value.filter(keep)
}

async function load() {
  const api = services.value
  if (!api || publishing.value.kind === 'sending') return
  loading.value = 'loading'
  try {
    const fresh = await freshContent(api)
    if (fresh) draft.value = rebase(draft.value, fresh)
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
    let id = job.id
    if (!id) {
      const bytes = await file.arrayBuffer()
      const problem = pixelProblem(new Uint8Array(bytes))
      if (problem) {
        setJob(key, { stage: 'failed', message: MESSAGES[problem] })
        return
      }
      id = await photoId(bytes)
    }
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
    const target = jobs.value.find((item) => item.key === key)?.project
    if (target === undefined || !draft.value) return
    const next = attachPhoto(draft.value, target, { id, width: state.width, height: state.height })
    if (next === 'gone')
      notAdded.value = [...notAdded.value, { name: job.name, reason: words.photoHomeGone }]
    else draft.value = next
    jobs.value = jobs.value.filter((item) => item.key !== key)
    files.delete(key)
  } catch {
    setJob(key, { stage: 'failed' })
  }
}

function photoUrl(image: Image, size: PhotoSize = 'thumb'): string | undefined {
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
}

const preview = shallowRef<{ content: ContentSnapshot; view: PreviewView } | null>(null)

function openPreview(content: ContentSnapshot, kind: PreviewView['content'] = 'draft') {
  preview.value = { content, view: { lang: lang.value, device: 'computer', content: kind } }
}

function writePreview(page: PreviewPage) {
  const shown = preview.value
  if (!shown) return
  const files = Object.fromEntries(
    Object.entries(shown.content.files).map(([path, file]) => [path, file.text]),
  )
  const photos = Object.fromEntries(
    previewImages(files, page).flatMap((image) => {
      const url = photoUrl(image, 'large')
      return url ? [[photoFolder(image), url]] : []
    }),
  )
  store(KEYS.preview, { files, photos, page, lang: shown.view.lang } satisfies PreviewInput)
}

export const readPreview = () => stored<PreviewInput | null>(KEYS.preview, null)
export const PREVIEW_KEY = KEYS.preview

function edit(change: (current: Draft) => Draft) {
  if (draft.value) draft.value = change(draft.value)
}

function editWith<R extends { draft: Draft }>(change: (current: Draft) => R): R | undefined {
  if (!draft.value) return undefined
  const result = change(draft.value)
  draft.value = result.draft
  return result
}

const removal = shallowRef<{ before: Draft; after: Draft; what: WordKey }>()
const undone = computed(() => {
  if (!draft.value || !removal.value) return undefined
  return undoEdit(removal.value.before, removal.value.after, draft.value)
})

function remove(change: (current: Draft) => Draft, what: WordKey = 'removed') {
  const before = draft.value
  if (!before) return
  const after = change(before)
  if (after === before) return
  const latest = { before, after, what }
  draft.value = after
  removal.value = latest
  setTimeout(() => {
    if (removal.value === latest) removal.value = undefined
  }, UNDO_MS)
}

function undo() {
  if (undone.value) draft.value = undone.value
  removal.value = undefined
}

let polling = 0
let unsettled: string | undefined

function follow(commit: string | undefined) {
  unsettled = commit
  if (commit) store(KEYS.following, commit)
  else forget(KEYS.following)
}

const following = (commit: string) =>
  isWaiting(publishing.value) ? publishing.value.commit === commit : unsettled === commit

async function pollStatus() {
  const api = services.value
  const start = publishing.value
  const commit = isWaiting(start) ? start.commit : unsettled
  if (!api || !commit) return
  const run = ++polling
  follow(commit)
  let failures = 0
  while (run === polling && following(commit)) {
    const answer = await api.publishStatus(commit).catch(() => undefined)
    failures = answer ? 0 : failures + 1
    if (run !== polling || !following(commit)) return
    const current = publishing.value
    const shown = isWaiting(current)
    const sent = {
      commit,
      since: shown ? current.since : Date.now(),
      ...(answer?.usual
        ? { usual: answer.usual }
        : shown && current.usual
          ? { usual: current.usual }
          : {}),
    }
    const status = answer?.status
    const done = status === 'live' || status === 'failed'
    if (done && current.kind !== 'sending') {
      follow(undefined)
      if (shown || status === 'failed') publishing.value = { kind: status, ...sent }
      return
    }
    if (shown && status) publishing.value = { kind: status, ...sent }
    else if (shown && failures >= STATUS_TRIES) publishing.value = { kind: 'unchecked', ...sent }
    await sleep(failures >= STATUS_TRIES ? SLOW_POLL_MS : POLL_MS)
  }
}

type Sent = PublishResult | { outcome: 'unreachable'; message: Text }

async function send(api: Services, request: PublishRequest): Promise<Sent> {
  publishing.value = { kind: 'sending' }
  latestLoad++
  try {
    return await api.publish(request)
  } catch (error) {
    const text = (error as { text?: Text }).text
    return { outcome: 'unreachable', message: text ?? MESSAGES['publish-failed'] }
  }
}

async function settle(api: Services, sent: Draft) {
  void pollStatus()
  try {
    const fresh = await freshContent(api)
    if (fresh && draft.value) draft.value = keepLaterEdits(sent, draft.value, fresh)
  } catch {
    setTimeout(() => void load(), POLL_MS)
  }
}

async function publishDraft() {
  const api = services.value
  const sent = draft.value
  if (!api || !sent || publishing.value.kind === 'sending') return
  const since = Date.now()
  const result = await send(api, { changes: changes(sent) })
  publishing.value =
    result.outcome === 'unreachable'
      ? { kind: 'unreachable', message: result.message }
      : afterPublish(result, since)
  if (result.outcome === 'published' || result.outcome === 'unchanged') await settle(api, sent)
}

type Restored =
  | { kind: 'restoring' }
  | { kind: 'newer' }
  | { kind: 'refused' }
  | { kind: 'unreachable'; message: Text }

const currentDraft = (): Draft | undefined => draft.value

export type PreparedRestore = { draft: Draft; discards: Draft }

async function restoreVersion({ draft: restored, discards }: PreparedRestore): Promise<Restored> {
  const api = services.value
  if (!api || !draft.value || publishing.value.kind === 'sending')
    return { kind: 'unreachable', message: MESSAGES['publish-failed'] }
  const since = Date.now()
  let result = await send(api, { base: restored.base.commit, changes: changes(restored) })
  if (result.outcome === 'unreachable') {
    const now = await api.loadContent().catch(() => undefined)
    if (now && landedIn(restored, now)) result = { outcome: 'published', commit: now.commit }
  }
  const current = currentDraft()
  if (!current) return { kind: 'unreachable', message: MESSAGES['publish-failed'] }
  if (result.outcome === 'published' || result.outcome === 'unchanged') {
    publishing.value = afterPublish(result, since)
    draft.value = keepLaterEdits(discards, current, current.base)
    await settle(api, discards)
    return { kind: 'restoring' }
  }
  publishing.value = { kind: 'idle' }
  if (result.outcome === 'unreachable') return { kind: 'unreachable', message: result.message }
  if (result.outcome === 'invalid') return { kind: 'refused' }
  await load()
  return { kind: 'newer' }
}

type Connect = () => Promise<Services>
const firebase: Connect = async () => (await import('./firebase')).connect()

export async function startEditor(connect: Connect = firebase) {
  if (started) return
  started = true
  lang.value = stored<Lang>(KEYS.lang, 'cn')
  let saved = stored<SavedDraft | null>(KEYS.draft, null)
  jobs.value = restoreJobs(stored<Job[]>(KEYS.jobs, []))
  const before = stored<Publishing>(KEYS.publishing, { kind: 'idle' })
  publishing.value =
    before.kind === 'sending'
      ? { kind: 'idle' }
      : 'commit' in before && typeof before.since !== 'number'
        ? { ...before, since: Date.now() }
        : before
  unsettled = stored<string | undefined>(KEYS.following, undefined)
  online.value = navigator.onLine
  addEventListener('online', () => {
    online.value = true
    void pollStatus()
  })
  addEventListener('offline', () => {
    online.value = false
  })
  const saveDraft = () => {
    clearTimeout(saveTimer)
    const owner = account.value.kind === 'editor' ? account.value.email : undefined
    if (owner && draft.value) store(KEYS.draft, { owner, draft: draft.value } satisfies SavedDraft)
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

  let api: Services
  try {
    api = await connect()
  } catch {
    account.value = { kind: 'unavailable' }
    return
  }
  services.value = api
  api.watchAccount((next) => {
    const was = account.value.kind
    account.value = next
    if (next.kind === 'editor' && was !== 'editor') {
      if (saved?.owner === next.email) draft.value = saved.draft
      else forget(KEYS.draft)
      saved = null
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
    notAdded,
    publishing,
    online,
    found,
    pending,
    changeCount,
    edit,
    editWith,
    remove,
    undo,
    canUndo: computed(() => undone.value !== undefined),
    undoLabel: computed(() => removal.value?.what ?? 'removed'),
    discardLine(line: ChangeLine) {
      dropJobs((job) => targetFile(job.project) !== line.path)
      remove((current) => {
        const next = discardLine(current, line, latest)
        return alike(changes(next), changes(current)) ? current : next
      }, 'putBack')
    },
    load,
    sendLink: async (email: string) =>
      (await services.value?.sendLink(email, lang.value)) ?? 'send',
    finishLink: async (href: string, email?: string): Promise<LinkOutcome> =>
      (await services.value?.finishLink(href, email)) ?? 'not-a-link',
    async signOut() {
      preview.value = null
      for (const key of Object.values(KEYS).filter((key) => key !== KEYS.lang)) forget(key)
      draft.value = undefined
      latest = undefined
      removal.value = undefined
      jobs.value = []
      notAdded.value = []
      unsettled = undefined
      publishing.value = { kind: 'idle' }
      await services.value?.signOut()
    },

    addFiles(project: string, chosen: readonly File[]) {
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
      notAdded.value = [
        ...notAdded.value,
        ...refused.map(({ name, problem }) => ({ name, reason: MESSAGES[problem] })),
      ]
    },
    replaceFile(target: string, chosen: readonly File[]) {
      const before = jobs.value.filter((job) => job.project === target)
      this.addFiles(target, chosen.slice(0, 1))
      const added = jobs.value.some((job) => job.project === target && !before.includes(job))
      if (added) for (const { key } of before) this.removeJob(key)
    },
    retry: (key: string) => runJob(key),
    rename(from: string): string {
      const current = draft.value
      const name = current && findProject(current, from)?.title.en
      if (!current || name === undefined) return from
      const renamed = renameProject(current, from, name)
      draft.value = renamed.draft
      moveJobs(from, renamed.slug)
      return renamed.slug
    },
    moveJobs,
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

    photoUrl,
    preview,
    writePreview,
    openPreview,
    showDraftPreview() {
      if (draft.value) openPreview(draftSnapshot(draft.value))
    },
    setPreviewView(view: PreviewView | null) {
      preview.value = view && preview.value ? { ...preview.value, view } : null
    },

    publish: publishDraft,
    async listVersions() {
      return (await services.value?.listVersions()) ?? []
    },
    async prepareRestore(commit: string): Promise<PreparedRestore | undefined> {
      const api = services.value
      const discards = draft.value
      if (!api || !discards) return undefined
      const [now, then] = await Promise.all([api.loadContent(), api.loadContent(commit)])
      return { draft: restoreDraft(now, then), discards }
    },
    async previewVersion(commit: string) {
      const old = await services.value?.loadContent(commit)
      if (old) openPreview(old, 'earlier')
    },
    restore: restoreVersion,
    async discardAndReload() {
      const api = services.value
      if (!api) return
      loading.value = 'loading'
      try {
        const fresh = await freshContent(api)
        if (fresh) draft.value = startDraft(fresh)
        else if (draft.value) draft.value = startDraft(draft.value.base)
        dropJobs(() => false)
        removal.value = undefined
        publishing.value = { kind: 'idle' }
        loading.value = 'ready'
      } catch {
        loading.value = 'failed'
      }
    },
    closePublishing() {
      if (!isWaiting(publishing.value)) publishing.value = { kind: 'idle' }
    },
  }
}
