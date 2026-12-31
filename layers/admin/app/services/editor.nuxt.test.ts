import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readContent } from '../../../../scripts/lib/content-files'
import type {
  ContentSnapshot,
  DeployProgress,
  PublishResult,
} from '../../../../shared/schema/publish'
import { changes, draftSnapshot, startDraft } from '../logic/draft'
import { addProject, findProject, moveProject, setText, updateProject } from '../logic/editing'
import { addNews, deleteNews } from '../logic/news'
import { readPage } from '../logic/pages'
import { changeLines } from '../logic/publishing'
import type { Services } from './firebase'

const fixture = readContent('tests/fixtures/content')
if (fixture.kind !== 'read') throw new Error('fixture content has links')
const snapshot = (commit: string): ContentSnapshot => ({
  commit,
  files: Object.fromEntries(
    Object.entries(fixture.files).map(([path, text]) => [path, { version: `v-${path}`, text }]),
  ),
})

const FAILED: DeployProgress = { status: 'failed' }

function later<T>() {
  let release: (value: T) => void = () => undefined
  const promise = new Promise<T>((resolve) => {
    release = resolve
  })
  return { promise, release }
}

const uploaded = new Set<string>()
const bridge = () =>
  new File([readFileSync('app/assets/images/dev/bridge.jpg')], 'bridge.jpg', { type: 'image/jpeg' })
let signInAgain: () => void = () => undefined
const fake = (overrides: Partial<Services>): Services => ({
  watchAccount: (listener) => {
    signInAgain = () => {
      listener({ kind: 'signed-out' })
      listener({ kind: 'editor', email: 'editor@example.com' })
    }
    listener({ kind: 'editor', email: 'editor@example.com' })
    return () => undefined
  },
  sendLink: () => Promise.resolve('sent' as const),
  finishLink: () => Promise.resolve('not-a-link'),
  signOut: () => Promise.resolve(),
  loadContent: () => Promise.resolve(snapshot('a'.repeat(40))),
  listVersions: () => Promise.resolve([]),
  publish: () => Promise.resolve({ outcome: 'published', commit: 'b'.repeat(40) }),
  publishStatus: () => Promise.resolve({ status: 'live' }),
  photoEdited: () => Promise.resolve(null),
  photoState: (id: string) =>
    Promise.resolve(
      uploaded.has(id) ? { kind: 'ready', width: 3000, height: 2000 } : { kind: 'waiting' },
    ),
  upload: (id: string) => {
    uploaded.add(id)
    return Promise.resolve()
  },
  photoUrl: () => Promise.resolve(''),
  ...overrides,
})

type Editor = Awaited<ReturnType<typeof editorWith>>
function draftOf(editor: Editor) {
  const draft = editor.draft.value
  if (!draft) throw new Error('no draft')
  return draft
}

async function startWith(overrides: Partial<Services> = {}) {
  vi.resetModules()
  const module = await import('./editor')
  await module.startEditor(() => Promise.resolve(fake(overrides)))
  return module.useEditor()
}

async function editorWith(overrides: Partial<Services> = {}) {
  const editor = await startWith(overrides)
  await vi.waitFor(() => {
    expect(editor.loading.value).toBe('ready')
  })
  return editor
}

const renameLake = (editor: Editor, title: string) => {
  editor.edit((current) =>
    updateProject(current, 'lakeside-office', (item) => setText(item, 'title', 'en', title)),
  )
}
const renameBodu = (editor: Editor, title: string) => {
  editor.edit((current) =>
    updateProject(current, 'bodu-east-lane', (item) => setText(item, 'title', 'en', title)),
  )
}
const BODU = 'projects/bodu-east-lane.json'
const versionOf = (editor: Editor, path: string) =>
  changes(draftOf(editor)).find((change) => change.path === path)?.version

const LAKE = 'projects/lakeside-office.json'
const commitOf = (editor: Editor) => draftOf(editor).base.commit
const queue = (...answers: Promise<ContentSnapshot>[]) => {
  const calls = vi.fn(() => answers.shift() ?? Promise.resolve(snapshot('a'.repeat(40))))
  return calls
}

function bumped(commit: string, path: string): ContentSnapshot {
  const base = snapshot(commit)
  const file = base.files[path]
  if (!file) throw new Error(`no ${path}`)
  const text = file.text.replace('"en": "', '"en": "Changed elsewhere ')
  return { commit, files: { ...base.files, [path]: { version: 'v-other-editor', text } } }
}

beforeEach(() => {
  localStorage.clear()
  uploaded.clear()
})

describe('the editor', () => {
  it('keeps an upload that finishes after its new project was renamed', async () => {
    const upload = later<undefined>()
    const editor = await editorWith({
      upload: async (id: string) => {
        await upload.promise
        uploaded.add(id)
      },
    })
    const added = addProject(draftOf(editor), 'commercial')
    editor.draft.value = added.draft
    editor.addFiles(added.slug, [bridge()])
    editor.edit((current) =>
      updateProject(current, added.slug, (item) => setText(item, 'title', 'en', 'Lake House')),
    )
    const slug = editor.rename(added.slug)
    expect(slug).toBe('lake-house')
    upload.release(undefined)
    await vi.waitFor(() => {
      expect(editor.jobs.value).toEqual([])
    })
    expect(findProject(draftOf(editor), slug)?.images).toHaveLength(1)
  })

  it('an upload for a change that was undone, or for anything after discarding all, does not bring it back', async () => {
    const uploads = [later<undefined>(), later<undefined>()]
    const editor = await editorWith({
      upload: async (id: string) => {
        await uploads[uploaded.size]?.promise
        uploaded.add(id)
      },
    })
    renameBodu(editor, 'Bodu')
    editor.addFiles('bodu-east-lane', [bridge()])
    const [line] = changeLines(draftOf(editor))
    if (!line) throw new Error('no line')
    editor.discardLine(line)
    expect(editor.jobs.value).toEqual([])
    uploads[0]?.release(undefined)
    await vi.waitFor(() => {
      expect(uploaded.size).toBe(1)
    })
    renameLake(editor, 'Lake')
    editor.addFiles('lakeside-office', [bridge()])
    await editor.discardAndReload()
    expect(editor.jobs.value).toEqual([])
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(changes(draftOf(editor))).toEqual([])
  })

  it('says so when a photo finishes uploading after its article was deleted', async () => {
    const upload = later<undefined>()
    const editor = await editorWith({
      upload: async (id: string) => {
        await upload.promise
        uploaded.add(id)
      },
    })
    const slug = editor.editWith((draft) => addNews(draft, '2026-12-14'))?.slug ?? ''
    editor.addFiles(`news:${slug}`, [bridge()])
    editor.edit((draft) => deleteNews(draft, slug))
    upload.release(undefined)
    await vi.waitFor(() => {
      expect(editor.notAdded.value.map((file) => file.name)).toEqual(['bridge.jpg'])
    })
    expect(editor.jobs.value).toEqual([])
  })

  it('refuses a photo over 200 megapixels without uploading it', async () => {
    const upload = vi.fn(() => Promise.resolve())
    const editor = await editorWith({ upload })
    const header = [0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0x30, 0, 0x40, 0, 3]
    editor.addFiles(`news:x`, [
      new File([new Uint8Array(header)], 'gfx.jpg', { type: 'image/jpeg' }),
    ])
    await vi.waitFor(() => {
      expect(editor.jobs.value.map((job) => job.stage)).toEqual(['failed'])
    })
    expect(editor.jobs.value[0]?.message?.en).toContain('200 megapixels')
    expect(upload).not.toHaveBeenCalled()
  })

  it('a new choice of photo replaces the upload that failed; a refused file does not', async () => {
    let refuse = true
    const editor = await editorWith({
      upload: (id: string) => {
        if (refuse) return Promise.reject(new Error('offline'))
        uploaded.add(id)
        return Promise.resolve()
      },
    })
    const stages = () => editor.jobs.value.map((job) => job.stage)
    editor.replaceFile('careers:', [bridge()])
    await vi.waitFor(() => {
      expect(stages()).toEqual(['failed'])
    })
    editor.replaceFile('careers:', [new File(['x'], 'notes.txt', { type: 'text/plain' })])
    expect(stages()).toEqual(['failed'])
    expect(editor.notAdded.value.map((file) => file.name)).toEqual(['notes.txt'])
    refuse = false
    editor.replaceFile('careers:', [bridge()])
    await vi.waitFor(() => {
      expect(editor.jobs.value).toEqual([])
    })
    expect(readPage(draftOf(editor), 'pages/contact.json')?.careers.photo).toMatchObject({
      width: 3000,
    })
  })

  it('keeps checking the build after a status check fails', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    try {
      const answers = [Promise.reject(new Error('offline')), Promise.resolve(FAILED)]
      const editor = await editorWith({
        publishStatus: () => answers.shift() ?? Promise.resolve(FAILED),
      })
      renameLake(editor, 'Lake Office')
      await editor.publish()
      await vi.advanceTimersByTimeAsync(15_000)
      expect(editor.publishing.value.kind).toBe('failed')
    } finally {
      vi.useRealTimers()
    }
  })

  it('says the build could not be checked while the status check keeps failing, and still reports a failed build', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    try {
      let answer = () => Promise.reject<DeployProgress>(new Error('down'))
      const editor = await editorWith({ publishStatus: () => answer() })
      renameLake(editor, 'Lake Office')
      await editor.publish()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(editor.publishing.value.kind).toBe('unchecked')
      answer = () => Promise.resolve(FAILED)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(editor.publishing.value.kind).toBe('failed')
    } finally {
      vi.useRealTimers()
    }
  })

  it('checks the build again as soon as the computer is back online', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    try {
      let answer = () => Promise.reject<DeployProgress>(new Error('down'))
      const editor = await editorWith({ publishStatus: () => answer() })
      renameLake(editor, 'Lake Office')
      await editor.publish()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(editor.publishing.value.kind).toBe('unchecked')
      answer = () => Promise.resolve<DeployProgress>({ status: 'live' })
      window.dispatchEvent(new Event('online'))
      await vi.advanceTimersByTimeAsync(0)
      expect(editor.publishing.value.kind).toBe('live')
    } finally {
      vi.useRealTimers()
    }
  })

  it('a restore that is refused, or cannot be sent, leaves the draft as it was; one that goes out drops the changes it replaced', async () => {
    const answers: (() => Promise<PublishResult>)[] = [
      () => Promise.resolve({ outcome: 'invalid', errors: [] }),
      () => Promise.reject(new Error('timeout')),
      () => Promise.resolve({ outcome: 'published', commit: 'b'.repeat(40) }),
    ]
    const sent: unknown[] = []
    const editor = await editorWith({
      publish: (request) => {
        sent.push(request)
        return answers.shift()?.() ?? Promise.reject(new Error('no answer'))
      },
    })
    renameLake(editor, 'Not published yet')
    const before = draftOf(editor)
    const prepared = {
      draft: updateProject(startDraft(snapshot('a'.repeat(40))), 'bodu-east-lane', (item) =>
        setText(item, 'title', 'en', 'Old name'),
      ),
      discards: before,
    }

    expect(await editor.restore(prepared)).toEqual({ kind: 'refused' })
    expect(editor.draft.value).toBe(before)
    expect(await editor.restore(prepared)).toMatchObject({ kind: 'unreachable' })
    expect(editor.draft.value).toBe(before)
    expect(editor.publishing.value).toEqual({ kind: 'idle' })
    expect(sent[0]).toMatchObject({ base: 'a'.repeat(40) })

    expect(await editor.restore(prepared)).toEqual({ kind: 'restoring' })
    expect(changes(draftOf(editor))).toEqual([])
  })

  it('an edit made while a restore is sending is kept', async () => {
    const result = later<PublishResult>()
    const editor = await editorWith({ publish: () => result.promise })
    renameLake(editor, 'Replaced by the restore')
    const prepared = await editor.prepareRestore('c'.repeat(40))
    if (!prepared) throw new Error('not prepared')
    const restoring = editor.restore(prepared)
    renameLake(editor, 'Typed while sending')
    result.release({ outcome: 'published', commit: 'b'.repeat(40) })
    await restoring
    expect(findProject(draftOf(editor), 'lakeside-office')?.title.en).toBe('Typed while sending')
  })

  const restoreOf = (editor: Editor) => ({
    draft: updateProject(startDraft(snapshot('a'.repeat(40))), 'bodu-east-lane', (item) =>
      setText(item, 'title', 'en', 'Old name'),
    ),
    discards: draftOf(editor),
  })

  it('a restore whose reply was lost but which reached the website counts as sent', async () => {
    let live = snapshot('a'.repeat(40))
    const editor = await editorWith({
      publish: () => Promise.reject(new Error('timeout')),
      loadContent: () => Promise.resolve(live),
    })
    const prepared = restoreOf(editor)
    live = { ...draftSnapshot(prepared.draft), commit: 'd'.repeat(40) }
    expect(await editor.restore(prepared)).toEqual({ kind: 'restoring' })
  })

  it('signing out while a restore is sending ends it quietly', async () => {
    const result = later<PublishResult>()
    const editor = await editorWith({ publish: () => result.promise })
    const restoring = editor.restore(restoreOf(editor))
    await editor.signOut()
    result.release({ outcome: 'published', commit: 'b'.repeat(40) })
    await expect(restoring).resolves.toMatchObject({ kind: 'unreachable' })
    expect(editor.draft.value).toBeUndefined()
  })

  it('reports a failed earlier build only once a later publish has settled, and could not be sent', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    try {
      const build = later<DeployProgress>()
      let refuse: (error: Error) => void = () => undefined
      let send = () =>
        Promise.resolve<PublishResult>({ outcome: 'published', commit: 'b'.repeat(40) })
      const editor = await editorWith({ publish: () => send(), publishStatus: () => build.promise })
      renameLake(editor, 'Lake Office')
      await editor.publish()
      send = () => new Promise<never>((_, reject) => (refuse = reject))
      renameLake(editor, 'Lake House')
      const sending = editor.publish()
      build.release(FAILED)
      await vi.advanceTimersByTimeAsync(0)
      expect(editor.publishing.value.kind).toBe('sending')
      refuse(new Error('down'))
      await sending
      expect(editor.publishing.value.kind).toBe('unreachable')
      await vi.advanceTimersByTimeAsync(15_000)
      expect(editor.publishing.value).toMatchObject({ kind: 'failed', commit: 'b'.repeat(40) })
    } finally {
      vi.useRealTimers()
    }
  })

  it('after a reload keeps the time Publish was pressed and follows the deploy step by step', async () => {
    const commit = 'b'.repeat(40)
    localStorage.setItem(
      'atl-editor-publishing',
      JSON.stringify({ kind: 'building', commit, since: 1000 }),
    )
    const editor = await editorWith({
      publishStatus: () => Promise.resolve({ status: 'going-live', usual: 330 }),
    })
    await vi.waitFor(() => {
      expect(editor.publishing.value).toEqual({
        kind: 'going-live',
        commit,
        since: 1000,
        usual: 330,
      })
    })
  })

  it('keeps following an earlier build after a reload', async () => {
    localStorage.setItem('atl-editor-following', JSON.stringify('b'.repeat(40)))
    const editor = await editorWith({ publishStatus: () => Promise.resolve(FAILED) })
    await vi.waitFor(() => {
      expect(editor.publishing.value).toMatchObject({ kind: 'failed', commit: 'b'.repeat(40) })
    })
  })

  it('a late build status for an earlier publish leaves the newer one waiting', async () => {
    const first = later<DeployProgress>()
    const commits = ['b'.repeat(40), 'c'.repeat(40)]
    const editor = await editorWith({
      publish: () => Promise.resolve({ outcome: 'published', commit: commits.shift() ?? '' }),
      publishStatus: (commit) =>
        commit === 'b'.repeat(40) ? first.promise : new Promise<never>(() => undefined),
    })
    renameLake(editor, 'Lake Office')
    await editor.publish()
    renameLake(editor, 'Lake House')
    await editor.publish()
    first.release({ status: 'live' })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(editor.publishing.value).toMatchObject({ commit: 'c'.repeat(40) })
    expect(editor.publishing.value.kind).not.toBe('live')
  })

  it('an article deleted while its publish is sending stays deleted', async () => {
    const result = later<PublishResult>()
    let live = snapshot('a'.repeat(40))
    const editor = await editorWith({
      publish: () => result.promise,
      loadContent: () => Promise.resolve(live),
    })
    const slug = editor.editWith((draft) => addNews(draft, '2026-12-14'))?.slug ?? ''
    live = draftSnapshot(draftOf(editor))
    const sending = editor.publish()
    editor.edit((draft) => deleteNews(draft, slug))
    result.release({ outcome: 'published', commit: 'b'.repeat(40) })
    await sending
    expect(changes(draftOf(editor))).toMatchObject([{ path: `news/${slug}.json`, text: null }])
  })

  it('offers to undo a removal for a few seconds, then stops', async () => {
    const editor = await editorWith()
    const before = draftOf(editor)
    vi.useFakeTimers()
    try {
      editor.remove((draft) => deleteNews(draft, 'ies-awards-2026'))
      expect(editor.canUndo.value).toBe(true)
      editor.undo()
      expect(changes(draftOf(editor))).toEqual(changes(before))
      expect(editor.canUndo.value).toBe(false)

      editor.remove((draft) => deleteNews(draft, 'ies-awards-2026'))
      vi.advanceTimersByTime(10_000)
      expect(editor.canUndo.value).toBe(false)
      expect(changes(draftOf(editor))).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps edits made while a publish is sending, and sends only once', async () => {
    const result = later<PublishResult>()
    const publish = vi.fn(() => result.promise)
    const editor = await editorWith({ publish })
    renameLake(editor, 'Lake')
    const sending = editor.publish()
    void editor.publish()
    renameBodu(editor, 'Bodu')
    result.release({ outcome: 'published', commit: 'b'.repeat(40) })
    await sending
    expect(publish).toHaveBeenCalledTimes(1)
    expect(changes(draftOf(editor)).map((change) => change.path)).toEqual([
      'projects/bodu-east-lane.json',
    ])
  })

  it('keeps the old version for a file edited during a publish that someone else changed', async () => {
    const result = later<PublishResult>()
    let loads = 0
    const editor = await editorWith({
      publish: () => result.promise,
      loadContent: () =>
        Promise.resolve(loads++ === 0 ? snapshot('a'.repeat(40)) : bumped('b'.repeat(40), BODU)),
    })
    renameLake(editor, 'Lake')
    const sending = editor.publish()
    renameBodu(editor, 'Bodu')
    result.release({ outcome: 'published', commit: 'b'.repeat(40) })
    await sending
    expect(versionOf(editor, BODU)).toBe(`v-${BODU}`)
  })

  it('keeps edits typed while the content is loading', async () => {
    localStorage.setItem(
      'atl-editor-draft',
      JSON.stringify({ owner: 'editor@example.com', draft: startDraft(snapshot('a'.repeat(40))) }),
    )
    const content = later<ContentSnapshot>()
    const editor = await startWith({ loadContent: () => content.promise })
    renameBodu(editor, 'Bodu')
    content.release(snapshot('a'.repeat(40)))
    await vi.waitFor(() => {
      expect(editor.loading.value).toBe('ready')
    })
    expect(versionOf(editor, BODU)).toBe(`v-${BODU}`)
  })

  it('after a conflict, discarding loads the latest and the next publish sends its versions', async () => {
    let loads = 0
    const publish = vi.fn(() =>
      Promise.resolve<PublishResult>(
        publish.mock.calls.length === 1
          ? { outcome: 'changed-elsewhere', files: [BODU] }
          : { outcome: 'published', commit: 'c'.repeat(40) },
      ),
    )
    const editor = await editorWith({
      publish,
      loadContent: () =>
        Promise.resolve(loads++ === 0 ? snapshot('a'.repeat(40)) : bumped('b'.repeat(40), BODU)),
    })
    renameBodu(editor, 'Bodu')
    await editor.publish()
    expect(editor.publishing.value.kind).toBe('conflict')
    await editor.discardAndReload()
    expect(changes(draftOf(editor))).toEqual([])
    renameBodu(editor, 'Bodu again')
    expect(versionOf(editor, BODU)).toBe('v-other-editor')
  })

  it('undoing a change after someone else published puts back their version', async () => {
    let loads = 0
    const editor = await editorWith({
      loadContent: () =>
        Promise.resolve(loads++ === 0 ? snapshot('a'.repeat(40)) : bumped('b'.repeat(40), BODU)),
    })
    renameBodu(editor, 'Bodu')
    await editor.load()
    const [line] = changeLines(draftOf(editor))
    if (!line) throw new Error('no line')
    editor.discardLine(line)
    expect(changes(draftOf(editor))).toEqual([])
    expect(findProject(draftOf(editor), 'bodu-east-lane')?.title.en).toMatch(/^Changed elsewhere/)
    renameBodu(editor, 'Bodu again')
    expect(versionOf(editor, BODU)).toBe('v-other-editor')
  })

  it('undoing the Undo of a change someone else also published brings it back still in conflict', async () => {
    const theirs = bumped('b'.repeat(40), BODU)
    const order = theirs.files['order.json']
    if (!order) throw new Error('no order')
    const years = JSON.parse(order.text) as Record<string, string[]>
    const reordered = { ...years, '2025': (years['2025'] ?? []).toReversed() }
    theirs.files['order.json'] = { version: 'v-other-order', text: JSON.stringify(reordered) }
    let loads = 0
    const editor = await editorWith({
      loadContent: () => Promise.resolve(loads++ === 0 ? snapshot('a'.repeat(40)) : theirs),
    })
    editor.edit((current) => moveProject(current, 'bodu-east-lane', 2020, 0))
    await editor.load()
    const line = changeLines(draftOf(editor)).find((item) => item.path === BODU)
    if (!line) throw new Error('no line')
    editor.discardLine(line)
    expect(changes(draftOf(editor))).toEqual([])
    editor.undo()
    expect(versionOf(editor, BODU)).toBe(`v-${BODU}`)
    expect(versionOf(editor, 'order.json')).toBe('v-order.json')
  })

  it('comes back idle after a reload in the middle of sending', async () => {
    localStorage.setItem('atl-editor-publishing', JSON.stringify({ kind: 'sending' }))
    const editor = await editorWith()
    expect(editor.publishing.value.kind).toBe('idle')
  })

  it('still shows the publish as saved when loading afterwards fails', async () => {
    let loads = 0
    const editor = await editorWith({
      publishStatus: () => Promise.resolve({ status: 'building' }),
      loadContent: () =>
        loads++ === 0
          ? Promise.resolve(snapshot('a'.repeat(40)))
          : Promise.reject(new Error('down')),
    })
    renameLake(editor, 'Lake')
    await editor.publish()
    expect(['saved', 'building']).toContain(editor.publishing.value.kind)
  })

  it('keeps the old version for a sent file edited again if someone else changed it after', async () => {
    const result = later<PublishResult>()
    let loads = 0
    const editor = await editorWith({
      publish: () => result.promise,
      loadContent: () =>
        Promise.resolve(loads++ === 0 ? snapshot('a'.repeat(40)) : bumped('c'.repeat(40), LAKE)),
    })
    renameLake(editor, 'Lake')
    const sending = editor.publish()
    renameLake(editor, 'Lake again')
    result.release({ outcome: 'published', commit: 'b'.repeat(40) })
    await sending
    expect(versionOf(editor, LAKE)).toBe(`v-${LAKE}`)
  })

  it('does not load while a publish is sending', async () => {
    const result = later<PublishResult>()
    const loadContent = vi.fn(() => Promise.resolve(snapshot('a'.repeat(40))))
    const editor = await editorWith({ publish: () => result.promise, loadContent })
    renameLake(editor, 'Lake')
    const sending = editor.publish()
    signInAgain()
    expect(loadContent).toHaveBeenCalledTimes(1)
    result.release({ outcome: 'published', commit: 'b'.repeat(40) })
    await sending
  })

  it('drops a load that was already running when a publish started', async () => {
    const result = later<PublishResult>()
    const slow = later<ContentSnapshot>()
    const editor = await editorWith({
      publish: () => result.promise,
      loadContent: queue(Promise.resolve(snapshot('a'.repeat(40))), slow.promise),
    })
    signInAgain()
    renameLake(editor, 'Lake')
    const sending = editor.publish()
    slow.release(snapshot('e'.repeat(40)))
    await vi.waitFor(() => {
      expect(editor.loading.value).toBe('ready')
    })
    expect(commitOf(editor)).toBe('a'.repeat(40))
    result.release({ outcome: 'published', commit: 'b'.repeat(40) })
    await sending
  })

  it('previews an earlier version without touching the draft', async () => {
    const old = bumped('d'.repeat(40), LAKE)
    const editor = await editorWith({
      loadContent: (commit) => Promise.resolve(commit ? old : snapshot('a'.repeat(40))),
    })
    renameLake(editor, 'Lake')
    const draft = draftOf(editor)
    await editor.previewVersion(old.commit)
    expect(editor.preview.value).toMatchObject({ content: old, view: { content: 'earlier' } })
    expect(draftOf(editor)).toBe(draft)
  })

  it('keeps the newer of two overlapping loads', async () => {
    const slow = later<ContentSnapshot>()
    const editor = await editorWith({
      loadContent: queue(
        Promise.resolve(snapshot('a'.repeat(40))),
        slow.promise,
        Promise.resolve(snapshot('n'.repeat(40))),
      ),
    })
    signInAgain()
    signInAgain()
    await vi.waitFor(() => {
      expect(commitOf(editor)).toBe('n'.repeat(40))
    })
    slow.release(snapshot('o'.repeat(40)))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(commitOf(editor)).toBe('n'.repeat(40))
  })
})
