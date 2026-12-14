import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readContent } from '../../../../scripts/lib/content-files'
import type { ContentSnapshot, PublishResult } from '../../../../shared/schema/publish'
import { changes } from '../logic/draft'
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
const fake = (overrides: Partial<Services>): Services => ({
  watchAccount: (listener) => {
    listener({ kind: 'editor', email: 'editor@example.com' })
    return () => undefined
  },
  sendLink: () => Promise.resolve(),
  finishLink: () => Promise.resolve('not-a-link'),
  signOut: () => Promise.resolve(),
  loadContent: () => Promise.resolve(snapshot('a'.repeat(40))),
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

async function editorWith(overrides: Partial<Services> = {}) {
  vi.resetModules()
  const module = await import('./editor')
  await module.startEditor(() => Promise.resolve(fake(overrides)))
  const editor = module.useEditor()
  await vi.waitFor(() => {
    expect(editor.loading.value).toBe('ready')
  })
  return editor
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
    editor.edit((current) =>
      updateProject(current, 'lakeside-office', (item) => setText(item, 'title', 'en', 'Lake')),
    )
    const sending = editor.publish()
    void editor.publish()
    editor.edit((current) =>
      updateProject(current, 'bodu-east-lane', (item) => setText(item, 'title', 'en', 'Bodu')),
    )
    result.release({ outcome: 'published', commit: 'b'.repeat(40) })
    await sending
    expect(publish).toHaveBeenCalledTimes(1)
    expect(changes(draftOf(editor)).map((change) => change.path)).toEqual([
      'projects/bodu-east-lane.json',
    ])
  })
})
