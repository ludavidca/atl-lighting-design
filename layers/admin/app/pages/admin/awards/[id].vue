<script setup lang="ts">
import type { Text } from '~~/shared/schema/content'
import {
  addBody,
  deleteAward,
  findAward,
  moveAward,
  readAwards,
  toggleProject,
  updateAward,
  type Award,
} from '../../../logic/awards'
import { findProject, listProjects } from '../../../logic/editing'
import { fieldProblems, problemFor } from '../../../logic/publishing'
import { usePhotoTools } from '../../../services/crop'
import { useEditorPage } from '../../../services/page'
import { words, type WordKey } from '../../../words'

definePageMeta({ i18n: false, layout: false })

type Side = 'en' | 'cn'

const route = useRoute()
const { editor, frame, signInStep, onFrame, onSignIn } = useEditorPage('awards', {
  to: '/admin/awards',
  label: 'awards',
})
const photos = usePhotoTools(editor)
const w = (key: WordKey) => words[key][editor.lang.value]

const id = computed(() => String(route.params.id))
const award = computed(() => editor.draft.value && findAward(editor.draft.value, id.value))
const bodies = computed(() => (editor.draft.value ? readAwards(editor.draft.value).bodies : []))
const body = computed(() => bodies.value.find((item) => item.id === award.value?.body))
const target = computed(() => `award:${id.value}`)
const index = computed(() =>
  editor.draft.value
    ? readAwards(editor.draft.value).awards.findIndex((item) => item.id === id.value)
    : -1,
)
const found = computed(() => fieldProblems(editor.found.value, 'awards.json'))
const prefix = computed(() => `awards.${String(index.value)}`)
const sides = (field: string) => ({
  en: problemFor(found.value, `${prefix.value}.${field}.en`),
  cn: problemFor(found.value, `${prefix.value}.${field}.cn`),
})

const projects = computed(() =>
  (editor.draft.value ? listProjects(editor.draft.value) : []).map((project) => ({
    slug: project.slug,
    name: project.title[editor.lang.value] || project.title.en,
    url: project.cover ? editor.photoUrl(project.cover) : undefined,
  })),
)
const linked = computed(() =>
  (award.value?.projects ?? []).map(
    (slug) =>
      projects.value.find((item) => item.slug === slug) ?? { slug, name: slug, url: undefined },
  ),
)
const coverFallback = computed(() => {
  const draft = editor.draft.value
  const first = award.value?.projects?.[0]
  return draft && first ? findProject(draft, first)?.cover : undefined
})

function change(update: (item: Award) => Award) {
  editor.edit((draft) => updateAward(draft, id.value, update))
}

function setName(side: Side, value: string) {
  change((item) => ({ ...item, name: { ...item.name, [side]: value } }))
}

const yearText = ref('')
watchEffect(() => {
  yearText.value = award.value ? String(award.value.year) : ''
})
const MIN_YEAR = 1990
function setYear(year: number) {
  const current = award.value
  if (!current || year === current.year || year < MIN_YEAR || year > new Date().getFullYear() + 1)
    return
  editor.edit((draft) => moveAward(draft, id.value, year, 0))
}
function typedYear() {
  if (/^\d{4}$/.test(yearText.value.trim())) setYear(Number(yearText.value.trim()))
  yearText.value = award.value ? String(award.value.year) : ''
}

const picking = ref(false)
const newBody = ref<Text>({ en: '', cn: '' })
const addingBody = ref(false)
function saveBody() {
  const draft = editor.draft.value
  if (!draft || !newBody.value.en.trim() || !newBody.value.cn.trim()) return
  const added = addBody(draft, newBody.value)
  editor.draft.value = updateAward(added.draft, id.value, (item) => ({ ...item, body: added.id }))
  newBody.value = { en: '', cn: '' }
  addingBody.value = false
}

const asking = ref(false)
async function remove() {
  asking.value = false
  editor.edit((draft) => deleteAward(draft, id.value))
  await navigateTo('/admin/awards')
}
</script>

<template>
  <EditorFrame v-bind="frame" v-on="onFrame">
    <template #outside>
      <SignInPanel :step="signInStep" :lang="frame.lang" v-on="onSignIn" />
    </template>
    <main v-if="!award">
      <div class="empty">
        <h2>{{ w('itemGone') }}</h2>
        <p>{{ w('itemGoneBody') }}</p>
        <NuxtLink class="btn" to="/admin/awards">{{ w('awards') }}</NuxtLink>
      </div>
    </main>
    <main v-else class="narrow">
      <div class="head">
        <div>
          <h1>{{ award.name[frame.lang] || w('newAward') }}</h1>
        </div>
      </div>

      <section class="sec">
        <header>
          <h2>{{ w('whichProjects') }}</h2>
        </header>
        <div v-for="project in linked" :key="project.slug" class="row">
          <span class="thumb"><img v-if="project.url" :src="project.url" alt="" /></span>
          <div class="txt">
            <b>{{ project.name }}</b>
          </div>
          <button
            class="btn quiet"
            type="button"
            @click="change((item) => toggleProject(item, project.slug))"
          >
            {{ w('remove') }}
          </button>
        </div>
        <div v-if="!linked.length" class="row">
          <div class="txt">
            <b>{{ w('noProjectLinked') }}</b>
          </div>
        </div>
        <button class="btn" type="button" @click="picking = true">{{ w('chooseProjects') }}</button>
      </section>

      <section class="sec">
        <header>
          <h2>{{ w('award') }}</h2>
        </header>
        <div class="field">
          <span class="lab">{{ w('year') }}</span>
          <div class="stepper">
            <button
              class="iconbtn"
              type="button"
              :aria-label="w('yearEarlier')"
              @click="setYear(award.year - 1)"
            >
              <EditorIcon name="down" />
            </button>
            <input
              v-model="yearText"
              inputmode="numeric"
              :aria-label="w('year')"
              @change="typedYear"
            />
            <button
              class="iconbtn"
              type="button"
              :aria-label="w('yearLater')"
              @click="setYear(award.year + 1)"
            >
              <EditorIcon name="up" />
            </button>
          </div>
        </div>
        <div class="field">
          <span class="lab">{{ w('awardingBody') }}</span>
          <div class="seg">
            <button
              v-for="item in bodies"
              :key="item.id"
              type="button"
              :aria-pressed="award.body === item.id"
              @click="change((current) => ({ ...current, body: item.id }))"
            >
              {{ item.name[frame.lang] }}
            </button>
            <button type="button" :aria-pressed="addingBody" @click="addingBody = !addingBody">
              <EditorIcon name="plus" />{{ w('anotherBody') }}
            </button>
          </div>
          <p class="note soft">
            <EditorIcon name="eye" /><span>{{
              body?.international ? w('shownBoth') : w('shownChinese')
            }}</span>
          </p>
        </div>
        <div v-if="addingBody" class="listedit">
          <div class="grow">
            <BilingualField
              id="new-body"
              :label="words.bodyName"
              :value="newBody"
              :lang="frame.lang"
              @update="(side: Side, value: string) => (newBody = { ...newBody, [side]: value })"
            />
            <button class="btn primary" type="button" @click="saveBody">{{ w('add') }}</button>
          </div>
        </div>
        <BilingualField
          id="prize"
          :label="words.prize"
          :value="award.name"
          :lang="frame.lang"
          :problems="sides('name')"
          @update="setName"
        />
        <div class="field">
          <span class="lab">{{ w('result') }}</span>
          <div class="seg">
            <button
              v-for="result in ['won', 'shortlisted'] as const"
              :key="result"
              type="button"
              :aria-pressed="award.result === result"
              @click="change((item) => ({ ...item, result }))"
            >
              {{ w(result) }}
            </button>
          </div>
        </div>
      </section>

      <section class="sec">
        <header>
          <h2>{{ w('photo') }}</h2>
          <p>{{ w('awardPhotoHelp') }}</p>
        </header>
        <SinglePhoto
          :label="w('photo')"
          :photo="award.image ?? coverFallback"
          :url="photos.url(award.image ?? coverFallback)"
          :job="photos.job(target)"
          :lang="frame.lang"
          :removable="!!award.image"
          @add="(files) => photos.add(target, files)"
          @crop="photos.cropping.value = award.image ?? coverFallback"
          @remove="change(({ image: _gone, ...item }) => item)"
          @dismiss="photos.job(target) && editor.removeJob(photos.job(target)?.key ?? '')"
        />
      </section>

      <section class="sec">
        <button class="btn del" type="button" @click="asking = true">
          <EditorIcon name="trash" />{{ w('deleteAward') }}
        </button>
      </section>
    </main>
    <ProjectPicker
      v-if="picking && award"
      :title="w('pickProjects')"
      :projects="projects"
      :selected="award.projects ?? []"
      :lang="frame.lang"
      @toggle="(slug) => change((item) => toggleProject(item, slug))"
      @close="picking = false"
    />
    <ConfirmDialog
      v-if="asking"
      :title="w('deleteAwardTitle')"
      :body="w('deleteAwardBody')"
      :ok="w('delete')"
      :cancel="w('cancel')"
      :close="w('close')"
      danger
      @ok="remove"
      @cancel="asking = false"
    />
    <CropDialog
      v-if="photos.cropping.value"
      :photo="photos.cropping.value"
      :original="photos.original(photos.cropping.value)"
      :edited="photos.edited(photos.cropping.value)"
      :lang="frame.lang"
      :saving="photos.saving.value"
      :problem="photos.problem.value"
      @save="photos.save"
      @close="photos.cropping.value = undefined"
    />
  </EditorFrame>
</template>
