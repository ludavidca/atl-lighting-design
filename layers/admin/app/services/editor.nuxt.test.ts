import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readContent } from '../../../../scripts/lib/content-files'
import type { ContentSnapshot, PublishResult } from '../../../../shared/schema/publish'
import { changes, startDraft } from '../logic/draft'
import { addProject, findProject, setText, updateProject } from '../logic/editing'
import type { Services } from './firebase'

const fixture = readContent('tests/fixtures/content')
if (fixture.kind !== 'read') throw new Error('fixture content has links')
const snapshot = (commit: string): ContentSnapshot => ({
  commit,
  files: Object.fromEntries(
    Object.entries(fixture.files).map(([path, text]) => [path, { version: `v-${path}`, text }]),
  ),
})

function later<T>() {
  let release: (value: T) => void = () => undefined
  const promise = new Promise<T>((resolve) => {
    release = resolve
  })
  return { promise, release }
}

const uploaded = new Set<string>()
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
  sendLink: () => Promise.resolve(),
  finishLink: () => Promise.resolve('not-a-link'),
  signOut: () => Promise.resolve(),
  loadContent: () => Promise.resolve(snapshot('a'.repeat(40))),
  listVersions: () => Promise.resolve([]),
  publish: () => Promise.resolve({ outcome: 'published', commit: 'b'.repeat(40) }),
  publishStatus: () => Promise.resolve('live'),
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
    editor.addFiles(added.slug, [
      new File([readFileSync('app/assets/images/dev/bridge.jpg')], 'bridge.jpg', {
        type: 'image/jpeg',
      }),
    ])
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

  it('comes back idle after a reload in the middle of sending', async () => {
    localStorage.setItem('atl-editor-publishing', JSON.stringify({ kind: 'sending' }))
    const editor = await editorWith()
    expect(editor.publishing.value.kind).toBe('idle')
  })

  it('still shows the publish as saved when loading afterwards fails', async () => {
    let loads = 0
    const editor = await editorWith({
      publishStatus: () => Promise.resolve('building'),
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
