<script setup lang="ts">
import type { Text } from '~~/shared/schema/content'
import type { ListedVersion as Version } from '~~/shared/schema/publish'
import { photoFolder } from '~~/shared/schema/photo-sizes'
import { readAwards } from '../../logic/awards'
import { listCategories } from '../../logic/categories'
import { fileDiff } from '../../logic/diff'
import { describe, type Shown } from '../../logic/diff-words'
import { readFile, readProject, startDraft, type Draft } from '../../logic/draft'
import { listProjects } from '../../logic/editing'
import { fieldWord } from '../../logic/field-names'
import type { NewsFile } from '../../logic/news'
import { summarise } from '../../logic/restore'
import {
  canPublish,
  changeLines,
  isWaiting,
  missingByFile,
  publishClock,
  type ChangeLine,
  type Publishing,
} from '../../logic/publishing'
import type { PreparedRestore } from '../../services/editor'
import { useEditorPage } from '../../services/page'
import { fill, words, type WordKey } from '../../words'

definePageMeta({ i18n: false, layout: false })

const { editor, frame, signInStep, onFrame, onSignIn } = useEditorPage('publish')
const w = (key: WordKey) => words[key][editor.lang.value]

const FILE_NAMES: Record<string, WordKey> = {
  'categories.json': 'categories',
  'order.json': 'projectOrder',
  'awards.json': 'awards',
  'pages/home.json': 'home',
  'offices.json': 'offices',
  'pages/contact.json': 'contact',
  'pages/site.json': 'siteText',
}

const FILE_PAGES: Record<string, string> = {
  'categories.json': '/admin/categories',
  'awards.json': '/admin/awards',
  'pages/home.json': '/admin/home',
  'offices.json': '/admin/contact',
  'pages/contact.json': '/admin/contact',
  'pages/site.json': '/admin/contact',
}
const NEWS_FILE = /^news\/([^/]+)\.json$/

function newsTitle(path: string): string | undefined {
  const draft = editor.draft.value
  if (!draft || !NEWS_FILE.test(path)) return undefined
  const old = draft.base.files[path]
  const article = (readFile(draft, path) ?? (old && JSON.parse(old.text))) as NewsFile | undefined
  return article?.title[editor.lang.value] || article?.title.en || w('untitledArticle')
}

const pageFor = (path: string) => {
  const news = NEWS_FILE.exec(path)?.[1]
  return news ? `/admin/news/${news}` : FILE_PAGES[path]
}

const lines = computed(() => (editor.draft.value ? changeLines(editor.draft.value) : []))
const state = computed(() => editor.publishing.value)
const ready = computed(
  () =>
    !!editor.draft.value &&
    canPublish(editor.draft.value, editor.pending.value, editor.found.value),
)

function projectName(slug: string): string {
  const draft = editor.draft.value
  if (!draft) return slug
  const path = `projects/${slug}.json`
  const project = readProject(draft, path) ?? readProject(startDraft(draft.base), path)
  return project?.title[editor.lang.value] || project?.title.en || w('untitledProject')
}

function fieldName(file: string, field: string): string {
  const key = fieldWord(file, field)
  if (!key) return field
  const parts = field.split('.')
  const side = parts.includes('en') ? w('inEnglish') : parts.includes('cn') ? w('inChinese') : ''
  return `${w(key)}${side}`
}

const names = computed(() => {
  const draft = editor.draft.value
  if (!draft) return {}
  const live = startDraft(draft.base)
  return Object.fromEntries(
    [live, draft].flatMap((from) => [
      ...listCategories(from).map(({ id, name }) => [id, name] as const),
      ...readAwards(from).bodies.map(({ id, name }) => [id, name] as const),
      ...listProjects(from).map(({ slug, title }) => [slug, title] as const),
    ]),
  )
})

const opened = ref(new Set<string>())
function toggle(path: string) {
  const next = new Set(opened.value)
  if (!next.delete(path)) next.add(path)
  opened.value = next
}

function detailsOf(path: string): Shown[] {
  const draft = editor.draft.value
  if (!draft) return []
  const found = fileDiff(path, readFile(startDraft(draft.base), path), readFile(draft, path))
  return describe(path, found, editor.lang.value, names.value)
}

const details = computed(() =>
  Object.fromEntries([...opened.value].map((path) => [path, detailsOf(path)])),
)

const urls = computed(() =>
  Object.fromEntries(
    Object.values(details.value)
      .flat()
      .flatMap((item) =>
        item.kind === 'photos'
          ? [...item.added, ...item.removed]
          : item.kind === 'photo'
            ? [item.before, item.after].filter((photo) => photo !== undefined)
            : item.kind === 'note'
              ? item.photos
              : [],
      )
      .map((image) => [photoFolder(image), editor.photoUrl(image)]),
  ),
)

const discarding = ref(false)
async function discard() {
  discarding.value = false
  await editor.discardAndReload()
}

function lineTitle(line: ChangeLine): string {
  if (line.project) return projectName(line.project)
  const news = newsTitle(line.path)
  if (news) return news
  const key = FILE_NAMES[line.path]
  return key ? w(key) : line.path
}

const KIND: Record<ChangeLine['kind'], WordKey> = {
  added: 'changeAdded',
  edited: 'changeEdited',
  deleted: 'changeDeleted',
}

const blockers = computed(() =>
  missingByFile(editor.found.value).map(({ file, fields }) => {
    const slug = /^projects\/([^/]+)\.json$/.exec(file)?.[1]
    const name = slug ? projectName(slug) : lineTitle({ path: file, kind: 'edited' })
    return {
      key: file,
      text: fill(w('stillNeeds'), {
        name,
        fields: [...new Set(fields.map((field) => fieldName(file, field)))].join(
          w('listSeparator'),
        ),
      }),
      to: slug ? `/admin/projects/${slug}` : pageFor(file),
    }
  }),
)

const STEPS: { kinds: Publishing['kind'][]; label: WordKey }[] = [
  { kinds: ['sending'], label: 'stepSending' },
  { kinds: ['saved', 'checking'], label: 'stepChecking' },
  { kinds: ['building'], label: 'stepBuilding' },
  { kinds: ['going-live'], label: 'stepGoingLive' },
  { kinds: ['live'], label: 'stepLive' },
]
const stepClass = (index: number) => {
  const at = STEPS.findIndex((item) => item.kinds.includes(state.value.kind))
  if (state.value.kind === 'live' || index < at) return 'done'
  return index === at ? 'now' : ''
}
type Restoring =
  | { kind: 'idle' }
  | { kind: 'drafts'; version: Version }
  | { kind: 'confirm'; version: Version; prepared: PreparedRestore }
  | { kind: 'newer' }
  | { kind: 'refused' }
  | { kind: 'unreachable'; message: Text }

const versions = ref<Version[] | 'loading' | 'failed'>('loading')
const restoring = ref<Restoring>({ kind: 'idle' })

async function loadVersions() {
  versions.value = 'loading'
  try {
    versions.value = await editor.listVersions()
  } catch {
    versions.value = 'failed'
  }
}
const inProgress = computed(() => STEPS.some((step) => step.kinds.includes(state.value.kind)))

const now = ref(Date.now())
let ticking: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  ticking = setInterval(() => (now.value = Date.now()), 1000)
})
onBeforeUnmount(() => {
  clearInterval(ticking)
})
const clock = computed(() =>
  isWaiting(state.value)
    ? publishClock(state.value.since, now.value, state.value.usual)
    : undefined,
)
watch(
  () => editor.account.value.kind === 'editor' && !inProgress.value,
  (ready) => {
    if (ready) void loadVersions()
  },
  { immediate: true },
)

const opening = ref(false)
async function open(load: () => Promise<unknown>) {
  opening.value = true
  try {
    await load()
  } catch {
    versions.value = 'failed'
  }
  opening.value = false
}

function prepare(version: Version) {
  restoring.value = { kind: 'idle' }
  return open(async () => {
    const prepared = await editor.prepareRestore(version.commit)
    if (prepared) restoring.value = { kind: 'confirm', version, prepared }
  })
}

function askRestore(version: Version) {
  if (lines.value.length > 0) restoring.value = { kind: 'drafts', version }
  else void prepare(version)
}

async function restore(prepared: PreparedRestore) {
  restoring.value = { kind: 'idle' }
  const restored = await editor.restore(prepared)
  if (restored.kind === 'restoring') return
  restoring.value = restored
  if (restored.kind === 'newer') void loadVersions()
}

const summary = computed(() =>
  restoring.value.kind === 'confirm' ? summarise(restoring.value.prepared.draft) : undefined,
)

function restoreLabel(prepared: Draft, path: string): string {
  const old = prepared.base.files[path]
  const item = (readFile(prepared, path) ?? (old && JSON.parse(old.text))) as
    { title?: { en: string; cn: string } } | undefined
  const title = item?.title?.[editor.lang.value] || item?.title?.en
  const key = FILE_NAMES[path]
  return title ?? (key ? w(key) : path)
}

const EMPTY_TITLE: Partial<Record<Publishing['kind'], WordKey>> = {
  failed: 'nothingToPublish',
  unchecked: 'notCheckedYet',
}

const SUMMARY: {
  part: 'back' | 'revert' | 'gone'
  label: WordKey
  icon: 'undo' | 'edit' | 'trash'
}[] = [
  { part: 'back', label: 'comesBack', icon: 'undo' },
  { part: 'revert', label: 'goesBack', icon: 'edit' },
  { part: 'gone', label: 'takenOff', icon: 'trash' },
]
</script>

<template>
  <EditorFrame v-bind="frame" v-on="onFrame">
    <template #outside>
      <SignInPanel :step="signInStep" :lang="frame.lang" v-on="onSignIn" />
    </template>
    <main v-if="inProgress" class="narrow">
      <div class="head">
        <div>
          <h1>{{ state.kind === 'live' ? w('isLive') : w('publishing') }}</h1>
          <p class="lede">{{ state.kind === 'live' ? w('isLiveBody') : w('publishingBody') }}</p>
        </div>
      </div>
      <div class="steps" role="status">
        <div v-for="(item, index) in STEPS" :key="item.label" :class="stepClass(index)">
          {{ w(item.label) }}
        </div>
      </div>
      <p v-if="clock" class="clock">
        {{ fill(w('publishClock'), { time: clock.shown, minutes: String(clock.minutes) }) }}
      </p>
      <p v-if="clock?.slow" class="note soft">
        <EditorIcon name="history" /><span>{{ w('publishSlow') }}</span>
      </p>
      <p v-if="state.kind === 'live'">
        <button class="btn primary" type="button" @click="editor.closePublishing()">
          {{ w('done') }}
        </button>
      </p>
    </main>
    <main v-else class="narrow">
      <div class="head">
        <div>
          <h1>{{ w('publish') }}</h1>
          <p v-if="lines.length" class="lede">{{ w('publishLede') }}</p>
        </div>
      </div>
      <p class="hint">
        <EditorIcon name="publish" /><span>{{ w('publishOften') }}</span>
      </p>
      <div v-if="state.kind === 'failed'" class="hint bad" role="alert">
        <EditorIcon name="alert" /><span>{{ w('buildFailed') }}</span>
        <button class="btn" type="button" @click="editor.closePublishing()">
          {{ w('dismiss') }}
        </button>
      </div>
      <div v-else-if="state.kind === 'conflict'" class="hint bad" role="alert">
        <EditorIcon name="alert" /><span>{{ w('conflict') }}</span>
        <button class="btn" type="button" @click="discarding = true">
          {{ w('discardMine') }}
        </button>
      </div>
      <div v-else-if="state.kind === 'unchecked'" class="hint" role="status">
        <EditorIcon name="alert" /><span>{{ w('statusUnknown') }}</span>
      </div>
      <div v-else-if="state.kind === 'unreachable'" class="hint bad" role="alert">
        <EditorIcon name="alert" /><span>{{ state.message[frame.lang] }}</span>
      </div>
      <div v-else-if="state.kind === 'invalid'" class="hint bad" role="alert">
        <EditorIcon name="alert" /><span>{{ w('refusedByCheck') }}</span>
        <button class="btn" type="button" @click="editor.closePublishing()">
          {{ w('dismiss') }}
        </button>
        <button class="btn" type="button" @click="discarding = true">
          {{ w('discardMine') }}
        </button>
      </div>
      <template v-if="lines.length">
        <section class="list">
          <div v-for="line in lines" :key="line.path" class="change">
            <div class="row">
              <span class="muted"
                ><EditorIcon
                  :name="
                    line.kind === 'deleted' ? 'trash' : line.kind === 'added' ? 'plus' : 'edit'
                  "
              /></span>
              <NuxtLink
                v-if="line.kind !== 'deleted' && (line.project || pageFor(line.path))"
                class="txt"
                :to="line.project ? `/admin/projects/${line.project}` : (pageFor(line.path) ?? '')"
              >
                <b>{{ lineTitle(line) }}</b><span>{{ w(KIND[line.kind]) }}</span>
              </NuxtLink>
              <div v-else class="txt">
                <b>{{ lineTitle(line) }}</b><span>{{ w(KIND[line.kind]) }}</span>
              </div>
              <button
                class="btn quiet"
                type="button"
                :aria-expanded="opened.has(line.path)"
                :aria-controls="`details-${line.path}`"
                @click="toggle(line.path)"
              >
                <EditorIcon :name="opened.has(line.path) ? 'up' : 'down'" />{{
                  w(opened.has(line.path) ? 'hideChanges' : 'seeChanges')
                }}
              </button>
              <button
                class="btn quiet"
                type="button"
                :aria-label="fill(w('undoThis'), { name: lineTitle(line) })"
                @click="editor.discardLine(line)"
              >
                <EditorIcon name="undo" />{{ w('undo') }}
              </button>
            </div>
            <ChangeDetails
              v-if="opened.has(line.path)"
              :id="`details-${line.path}`"
              :items="details[line.path] ?? []"
              :lang="frame.lang"
              :urls="urls"
            />
          </div>
        </section>
        <section v-if="blockers.length" class="sec blockers">
          <header>
            <h2>{{ w('neededFirst') }}</h2>
          </header>
          <template v-for="item in blockers" :key="item.key">
            <NuxtLink v-if="item.to" class="row" :to="item.to">
              <span class="bad"><EditorIcon name="alert" /></span>
              <span class="txt"
                ><b>{{ item.text }}</b></span
              >
              {{ w('fix') }}<EditorIcon name="right" />
            </NuxtLink>
            <div v-else class="row">
              <span class="bad"><EditorIcon name="alert" /></span>
              <span class="txt"
                ><b>{{ item.text }}</b></span
              >
            </div>
          </template>
        </section>
        <p v-if="editor.pending.value" class="note warn">
          <EditorIcon name="upload" /><span>{{ w('waitForUploads') }}</span>
        </p>
        <div class="foot-publish">
          <button class="btn primary" type="button" :disabled="!ready" @click="editor.publish()">
            <EditorIcon name="publish" />{{ w('publishChanges') }} ({{ lines.length }})
          </button>
          <button
            v-if="state.kind !== 'conflict' && state.kind !== 'invalid'"
            class="btn quiet"
            type="button"
            @click="discarding = true"
          >
            <EditorIcon name="trash" />{{ w('discardMine') }}
          </button>
        </div>
      </template>
      <div v-else class="empty">
        <h2>{{ w(EMPTY_TITLE[state.kind] ?? 'upToDate') }}</h2>
        <p>{{ w('changesListedHere') }}</p>
      </div>
      <EarlierVersions
        :versions="versions"
        :lang="frame.lang"
        :opening="opening"
        @preview="(version) => open(() => editor.previewVersion(version.commit))"
        @restore="askRestore"
        @retry="loadVersions"
      />
    </main>
    <ConfirmDialog
      v-if="restoring.kind === 'drafts'"
      :title="w('unpublishedTitle')"
      :body="w('unpublishedBody')"
      :ok="w('discardAndRestore')"
      :cancel="w('publishFirst')"
      :close="w('close')"
      danger
      @ok="restoring.kind === 'drafts' && prepare(restoring.version)"
      @cancel="restoring = { kind: 'idle' }"
    />
    <ConfirmDialog
      v-if="restoring.kind === 'newer'"
      :title="w('newerTitle')"
      :body="w('newerBody')"
      :ok="w('done')"
      :cancel="w('close')"
      :close="w('close')"
      @ok="restoring = { kind: 'idle' }"
      @cancel="restoring = { kind: 'idle' }"
    />
    <ConfirmDialog
      v-if="restoring.kind === 'refused' || restoring.kind === 'unreachable'"
      :title="w(restoring.kind === 'refused' ? 'restoreRefusedTitle' : 'restoreFailedTitle')"
      :body="restoring.kind === 'refused' ? w('restoreRefusedBody') : restoring.message[frame.lang]"
      :ok="w('done')"
      :cancel="w('close')"
      :close="w('close')"
      @ok="restoring = { kind: 'idle' }"
      @cancel="restoring = { kind: 'idle' }"
    />
    <EditorDialog
      v-if="restoring.kind === 'confirm' && summary"
      :close="w('close')"
      labelledby="restore-title"
      @close="restoring = { kind: 'idle' }"
    >
      <h2 id="restore-title">{{ w('restoreTitle') }}</h2>
      <p>
        {{
          summary.back.length + summary.revert.length + summary.gone.length
            ? w('restoreCompare')
            : w('restoreSame')
        }}
      </p>
      <template v-for="item in SUMMARY" :key="item.part">
        <template v-if="summary[item.part].length">
          <h3 class="diff-head">{{ w(item.label) }}</h3>
          <div v-for="path in summary[item.part]" :key="path" class="row diff-row">
            <span class="muted"><EditorIcon :name="item.icon" /></span>
            <div class="txt">
              <b>{{ restoreLabel(restoring.prepared.draft, path) }}</b>
            </div>
          </div>
        </template>
      </template>
      <p class="note soft">
        <EditorIcon name="history" /><span>{{ w('restoreNote') }}</span>
      </p>
      <div class="foot">
        <button class="btn" type="button" @click="restoring = { kind: 'idle' }">
          {{ w('cancel') }}
        </button>
        <button
          class="btn primary"
          type="button"
          :disabled="!(summary.back.length + summary.revert.length + summary.gone.length)"
          @click="restoring.kind === 'confirm' && restore(restoring.prepared)"
        >
          <EditorIcon name="undo" />{{ w('restoreAndPublish') }}
        </button>
      </div>
    </EditorDialog>
    <ConfirmDialog
      v-if="discarding"
      :title="w('discardTitle')"
      :body="w('discardBody')"
      :ok="w('discard')"
      :cancel="w('cancel')"
      :close="w('close')"
      danger
      @ok="discard"
      @cancel="discarding = false"
    />
  </EditorFrame>
</template>
