<script setup lang="ts">
import { readFile } from '../../logic/draft'
import type { ProjectFile } from '../../logic/editing'
import type { NewsFile } from '../../logic/news'
import { canPublish, changeLines, type ChangeLine } from '../../logic/publishing'
import { useEditorPage } from '../../services/page'
import { words, type WordKey } from '../../words'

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
  const current = readFile(draft, path) as ProjectFile | null
  const old = draft.base.files[path]
  const project = current ?? (old ? (JSON.parse(old.text) as ProjectFile) : undefined)
  return project?.title[editor.lang.value] || project?.title.en || w('untitledProject')
}

const FIELDS: Record<string, WordKey> = {
  title: 'fieldName',
  location: 'fieldPlace',
  description: 'fieldDescription',
  images: 'photos',
  cover: 'cover',
  category: 'categoryPickOne',
  name: 'fieldName',
  text: 'paragraph',
  heading: 'pageHeading',
  tabTitle: 'tabTitle',
  footer: 'footer',
  address: 'address',
  email: 'email',
  phone: 'telephone',
  label: 'figureLabel',
  value: 'figure',
  bio: 'biography',
  role: 'role',
  caption: 'caption',
  about: 'aboutParagraph',
}

function fieldName(field: string): string {
  const parts = field.split('.')
  const key = parts.find((part) => part in FIELDS)
  if (!key) return field
  const side = parts.includes('en') ? w('inEnglish') : parts.includes('cn') ? w('inChinese') : ''
  return `${w(FIELDS[key] ?? 'fieldName')}${side}`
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
  editor.found.value.map((problem) => {
    const slug = /^projects\/([^/]+)\.json$/.exec(problem.file)?.[1]
    return {
      key: `${problem.file}:${problem.field}`,
      title: slug ? projectName(slug) : lineTitle({ path: problem.file, kind: 'edited' }),
      text: `${fieldName(problem.field)}${w('colon')}${problem.message[editor.lang.value]}`,
      to: slug ? `/admin/projects/${slug}` : pageFor(problem.file),
    }
  }),
)

const STEPS: { kinds: string[]; label: WordKey }[] = [
  { kinds: ['sending'], label: 'stepSending' },
  { kinds: ['saved', 'building'], label: 'stepBuilding' },
  { kinds: ['live'], label: 'stepLive' },
]
const stepClass = (index: number) => {
  const at = STEPS.findIndex((item) => item.kinds.includes(state.value.kind))
  if (state.value.kind === 'live' || index < at) return 'done'
  return index === at ? 'now' : ''
}
const inProgress = computed(() =>
  ['sending', 'saved', 'building', 'live'].includes(state.value.kind),
)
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
      </div>
      <div v-else-if="state.kind === 'unreachable'" class="hint bad" role="alert">
        <EditorIcon name="alert" /><span>{{ state.message[frame.lang] }}</span>
      </div>
      <div v-else-if="state.kind === 'invalid'" class="hint bad" role="alert">
        <EditorIcon name="alert" /><span>{{ w('refusedByCheck') }}</span>
      </div>
      <template v-if="lines.length">
        <section class="list">
          <div v-for="line in lines" :key="line.path" class="row">
            <span class="muted"
              ><EditorIcon
                :name="line.kind === 'deleted' ? 'trash' : line.kind === 'added' ? 'plus' : 'edit'"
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
                ><b>{{ item.title }}</b
                ><span>{{ item.text }}</span></span
              >
              {{ w('fix') }}<EditorIcon name="right" />
            </NuxtLink>
            <div v-else class="row">
              <span class="bad"><EditorIcon name="alert" /></span>
              <span class="txt"
                ><b>{{ item.title }}</b
                ><span>{{ item.text }}</span></span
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
        </div>
      </template>
      <div v-else class="empty">
        <h2>{{ state.kind === 'failed' ? w('nothingToPublish') : w('upToDate') }}</h2>
        <p>{{ w('changesListedHere') }}</p>
      </div>
    </main>
  </EditorFrame>
</template>
