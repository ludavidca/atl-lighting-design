<script setup lang="ts">
import type { Image, Text } from '~~/shared/schema/content'
import { MESSAGES } from '~~/shared/schema/messages'
import { listCategories } from '../../../logic/categories'
import {
  confirmTranslation,
  deleteProject,
  findProject,
  moveProject,
  movePhoto,
  removePhoto,
  setCover,
  setText,
  updateProject,
  type ProjectFile,
} from '../../../logic/editing'
import { fieldProblems, problemFor } from '../../../logic/publishing'
import type { Refusal } from '../../../logic/uploads'
import { steppedYear, typedYear, yearBounds } from '../../../logic/years'
import { useEditorPage } from '../../../services/page'
import { fill, words, type WordKey } from '../../../words'

definePageMeta({ i18n: false, layout: false })

type TextField = 'title' | 'location' | 'description'
type Side = 'en' | 'cn'

const route = useRoute()
const { editor, frame, signInStep, onFrame, onSignIn } = useEditorPage('projects', {
  to: '/admin',
  label: 'projects',
})
const w = (key: WordKey) => words[key][editor.lang.value]

const slug = computed(() => String(route.params.slug))
const project = computed(() => editor.draft.value && findProject(editor.draft.value, slug.value))
const categories = computed(() => (editor.draft.value ? listCategories(editor.draft.value) : []))
const found = computed(() => fieldProblems(editor.found.value, `projects/${slug.value}.json`))
const jobs = computed(() => editor.jobs.value.filter((job) => job.project === slug.value))
const urls = computed(() =>
  Object.fromEntries(
    (project.value?.images ?? []).map((image) => [image.id, editor.photoUrl(image)]),
  ),
)

const LABELS: Record<TextField, WordKey> = {
  title: 'fieldName',
  location: 'fieldPlace',
  description: 'fieldDescription',
}
const label = (field: TextField): Text => words[LABELS[field]]
const problems = (field: TextField) => ({
  en: problemFor(found.value, `${field}.en`),
  cn: problemFor(found.value, `${field}.cn`),
})
const marked = (field: TextField) =>
  (['en', 'cn'] as const).filter((side) =>
    project.value?.machineTranslated?.includes(`${field}.${side}`),
  )

function change(update: (item: ProjectFile) => ProjectFile) {
  editor.edit((draft) => updateProject(draft, slug.value, update))
}

function settleName() {
  const renamed = editor.rename(slug.value)
  if (renamed !== slug.value) void navigateTo(`/admin/projects/${renamed}`, { replace: true })
}

const yearText = ref('')
watchEffect(() => {
  yearText.value = project.value?.year === undefined ? '' : String(project.value.year)
})
const thisYear = new Date().getFullYear()
const bounds = yearBounds(thisYear)

function setYear(year: number | null) {
  if (year === (project.value?.year ?? null)) return
  editor.edit((draft) => moveProject(draft, slug.value, year, 0))
}

function typed() {
  const year = typedYear(yearText.value, bounds)
  if (year !== 'invalid') setYear(year)
  yearText.value = project.value?.year === undefined ? '' : String(project.value.year)
}

function stepYear(step: number) {
  setYear(steppedYear(project.value?.year, step, bounds, thisYear))
}

const refused = ref<Refusal[]>([])
function addFiles(files: File[]) {
  refused.value = editor.addFiles(slug.value, files)
}
const refusalText = (refusal: Refusal) => MESSAGES[refusal.problem][editor.lang.value]

type Cropping =
  | { kind: 'closed' }
  | { kind: 'editing'; photo: Image }
  | { kind: 'saving'; photo: Image }
  | { kind: 'failed'; photo: Image; problem: Text }
const cropping = ref<Cropping>({ kind: 'closed' })
async function saveCrop(image: Image) {
  if (cropping.value.kind === 'closed') return
  const photo = cropping.value.photo
  cropping.value = { kind: 'saving', photo }
  const problem = await editor.editPhoto(slug.value, image)
  cropping.value = problem ? { kind: 'failed', photo, problem } : { kind: 'closed' }
}

const sheet = ref<number>()
const sheetPhoto = computed(() =>
  sheet.value === undefined ? undefined : project.value?.images[sheet.value],
)
function openSheet(id: string) {
  const index = project.value?.images.findIndex((image) => image.id === id) ?? -1
  sheet.value = index === -1 ? undefined : index
}
function moveInSheet(from: number, to: number) {
  change((item) => movePhoto(item, from, to))
  sheet.value = to
}
function removeInSheet() {
  const photo = sheetPhoto.value
  sheet.value = undefined
  if (photo) change((item) => removePhoto(item, photo.id))
}

const asking = ref(false)
async function remove() {
  asking.value = false
  editor.edit((draft) => deleteProject(draft, slug.value))
  await navigateTo('/admin')
}
function hideInstead() {
  asking.value = false
  change((item) => ({ ...item, hidden: true }))
}
</script>

<template>
  <EditorFrame v-bind="frame" v-on="onFrame">
    <template #outside>
      <SignInPanel :step="signInStep" :lang="frame.lang" v-on="onSignIn" />
    </template>
    <main v-if="!project">
      <div class="empty">
        <h2>{{ w('itemGone') }}</h2>
        <p>{{ w('itemGoneBody') }}</p>
        <NuxtLink class="btn" to="/admin">{{ w('projects') }}</NuxtLink>
      </div>
    </main>
    <main v-else class="narrow">
      <div class="head">
        <div>
          <h1>{{ project.title[frame.lang] || w('untitledProject') }}</h1>
        </div>
      </div>

      <section class="sec">
        <header>
          <h2>{{ w('photos') }}</h2>
          <p>{{ project.images.length ? w('photosHelp') : '' }}</p>
        </header>
        <PhotoUploader
          :photos="project.images"
          :urls="urls"
          :cover-id="project.cover?.id"
          :jobs="jobs"
          :retryable="jobs.filter((job) => editor.canRetry(job.key)).map((job) => job.key)"
          :lang="frame.lang"
          @add="addFiles"
          @move="(from, to) => change((item) => movePhoto(item, from, to))"
          @cover="(id) => change((item) => setCover(item, id))"
          @remove="(id) => change((item) => removePhoto(item, id))"
          @open="openSheet"
          @retry="(key) => editor.retry(key)"
          @dismiss="(key) => editor.removeJob(key)"
        />
        <p v-if="problemFor(found, 'images') || problemFor(found, 'cover')" class="note bad">
          <EditorIcon name="alert" /><span
            >{{ w('photos') }}{{ w('colon') }}{{ w('addOnePhoto') }}</span
          >
        </p>
      </section>

      <section class="sec">
        <header>
          <h2>{{ w('details') }}</h2>
        </header>
        <BilingualField
          id="title"
          :label="label('title')"
          :value="project.title"
          :lang="frame.lang"
          :problems="problems('title')"
          :marked="marked('title')"
          @update="
            (side: Side, value: string) => change((item) => setText(item, 'title', side, value))
          "
          @confirm="(side: Side) => change((item) => confirmTranslation(item, `title.${side}`))"
          @settle="(side: Side) => side === 'en' && settleName()"
        />
        <BilingualField
          id="location"
          :label="label('location')"
          :value="project.location"
          :lang="frame.lang"
          :problems="problems('location')"
          :marked="marked('location')"
          @update="
            (side: Side, value: string) => change((item) => setText(item, 'location', side, value))
          "
          @confirm="(side: Side) => change((item) => confirmTranslation(item, `location.${side}`))"
        />
        <div class="field">
          <span class="lab">{{ w('year') }}</span>
          <div class="stepper">
            <button
              class="iconbtn"
              type="button"
              :aria-label="w('yearEarlier')"
              @click="stepYear(-1)"
            >
              <EditorIcon name="down" />
            </button>
            <input
              v-model="yearText"
              inputmode="numeric"
              :aria-label="w('year')"
              :placeholder="w('none')"
              @change="typed"
            />
            <button class="iconbtn" type="button" :aria-label="w('yearLater')" @click="stepYear(1)">
              <EditorIcon name="up" />
            </button>
          </div>
          <button
            v-if="project.year !== undefined"
            class="btn quiet"
            type="button"
            @click="setYear(null)"
          >
            {{ w('clearYear') }}
          </button>
          <p v-else class="note warn">
            <EditorIcon name="warn" /><span>{{ w('noYearYet') }}</span>
          </p>
        </div>
        <div class="field">
          <span class="lab">{{ w('categoryPickOne') }}</span>
          <div class="seg">
            <button
              v-for="item in categories"
              :key="item.id"
              type="button"
              :aria-pressed="project.category === item.id"
              @click="change((current) => ({ ...current, category: item.id }))"
            >
              <EditorIcon v-if="project.category === item.id" name="check" />{{
                item.name[frame.lang]
              }}
            </button>
          </div>
          <NuxtLink class="btn quiet" to="/admin/categories"
            ><EditorIcon name="plus" />{{ w('newCategory') }}</NuxtLink
          >
        </div>
      </section>

      <section class="sec">
        <header>
          <h2>{{ w('fieldDescription') }}</h2>
          <p>{{ w('descriptionHelp') }}</p>
        </header>
        <BilingualField
          id="description"
          :label="label('description')"
          :value="project.description"
          :lang="frame.lang"
          :rows="10"
          :problems="problems('description')"
          :marked="marked('description')"
          @update="
            (side: Side, value: string) =>
              change((item) => setText(item, 'description', side, value))
          "
          @confirm="
            (side: Side) => change((item) => confirmTranslation(item, `description.${side}`))
          "
        />
      </section>

      <section class="sec">
        <header>
          <h2>{{ w('onWebsite') }}</h2>
        </header>
        <div class="danger-zone">
          <button
            class="switch"
            type="button"
            role="switch"
            :aria-checked="!project.hidden"
            @click="change((item) => ({ ...item, hidden: !item.hidden }))"
          >
            <i /><span>{{ project.hidden ? w('hiddenKept') : w('shownOnWebsite') }}</span>
          </button>
          <button class="btn del" type="button" @click="asking = true">
            <EditorIcon name="trash" />{{ w('deleteProject') }}
          </button>
        </div>
      </section>
    </main>
    <ConfirmDialog
      v-if="asking && project"
      :title="
        fill(w('deleteProjectTitle'), { name: project.title[frame.lang] || w('untitledProject') })
      "
      :body="fill(w('deleteProjectBody'), { count: project.images.length })"
      :ok="w('deleteProjectOk')"
      :cancel="w('cancel')"
      :close="w('close')"
      :alternative="project.hidden ? undefined : w('hideInstead')"
      danger
      @ok="remove"
      @cancel="asking = false"
      @alternative="hideInstead"
    />
    <EditorDialog
      v-if="refused.length"
      :close="w('close')"
      labelledby="refused-title"
      @close="refused = []"
    >
      <h2 id="refused-title">{{ w('notAdded') }}</h2>
      <div class="body">
        <div v-for="item in refused" :key="item.name" class="row">
          <span class="warn"><EditorIcon name="warn" /></span>
          <div class="txt">
            <b>{{ item.name }}</b><span>{{ refusalText(item) }}</span>
          </div>
        </div>
      </div>
      <div class="foot">
        <button class="btn primary" type="button" autofocus @click="refused = []">
          {{ w('gotIt') }}
        </button>
      </div>
    </EditorDialog>
    <PhotoSheet
      v-if="sheet !== undefined && sheetPhoto && cropping.kind === 'closed'"
      :photos="project?.images ?? []"
      :index="sheet"
      :cover-id="project?.cover?.id"
      :url="editor.photoUrl(sheetPhoto, 'large')"
      :lang="frame.lang"
      @show="(index: number) => (sheet = index)"
      @move="moveInSheet"
      @crop="cropping = { kind: 'editing', photo: sheetPhoto }"
      @cover="change((item) => setCover(item, sheetPhoto?.id ?? ''))"
      @remove="removeInSheet"
      @close="sheet = undefined"
    />
    <CropDialog
      v-if="cropping.kind !== 'closed'"
      :photo="cropping.photo"
      :original="
        editor.photoUrl(
          { id: cropping.photo.id, width: cropping.photo.width, height: cropping.photo.height },
          'large',
        )
      "
      :edited="editor.photoUrl(cropping.photo, 'large')"
      :lang="frame.lang"
      :saving="cropping.kind === 'saving'"
      :problem="cropping.kind === 'failed' ? cropping.problem[frame.lang] : undefined"
      @save="saveCrop"
      @close="cropping = { kind: 'closed' }"
    />
  </EditorFrame>
</template>
