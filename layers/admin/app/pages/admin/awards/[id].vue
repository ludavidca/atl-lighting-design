<script setup lang="ts">
import {
  deleteAward,
  findAward,
  giveNewBody,
  moveAward,
  newBodyProblems,
  readAwards,
  setOverride,
  toggleProject,
  updateAward,
  type Award,
  type AwardOverride,
} from '../../../logic/awards'
import { findProject } from '../../../logic/editing'
import { fieldProblems, problemFor } from '../../../logic/publishing'
import { blank, typed, type Side } from '../../../logic/text'
import { steppedYear, typedYear, yearBounds } from '../../../logic/years'
import { useProjectChoices } from '../../../services/choices'
import { usePhotoTools } from '../../../services/crop'
import { useEditorPage } from '../../../services/page'
import { words, type WordKey } from '../../../words'

definePageMeta({ i18n: false, layout: false })

const route = useRoute()
const { editor, frame, signInStep, onFrame, onSignIn } = useEditorPage('awards', {
  to: '/admin/awards',
  label: 'awards',
})
const photos = usePhotoTools(editor)
const { cropDialog } = photos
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

const projects = useProjectChoices(editor)
const linked = computed(() =>
  (award.value?.projects ?? []).map(
    (slug) =>
      projects.value.find((item) => item.id === slug) ?? { id: slug, name: slug, photo: undefined },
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

function setOverrideText(field: AwardOverride, side: Side, value: string) {
  change((item) => setOverride(item, field, side, value))
}

function setName(side: Side, value: string) {
  change((item) => ({ ...item, name: typed(item.name, side, value) }))
}

const yearText = ref('')
watchEffect(() => {
  yearText.value = award.value ? String(award.value.year) : ''
})
const thisYear = new Date().getFullYear()
const bounds = yearBounds(thisYear)
function setYear(year: number) {
  if (year !== award.value?.year) editor.edit((draft) => moveAward(draft, id.value, year, 0))
}
function settleYear() {
  const year = typedYear(yearText.value, bounds)
  if (typeof year === 'number') setYear(year)
  yearText.value = award.value ? String(award.value.year) : ''
}
function stepYear(step: number) {
  setYear(steppedYear(award.value?.year, step, bounds, thisYear))
}

const picking = ref(false)
const newBody = ref(blank())
const addingBody = ref(false)
const triedToAdd = ref(false)
const newBodyFound = computed(() =>
  triedToAdd.value && editor.draft.value ? newBodyProblems(editor.draft.value, newBody.value) : {},
)
function saveBody() {
  triedToAdd.value = true
  if (newBodyFound.value.en || newBodyFound.value.cn) return
  editor.edit((draft) => giveNewBody(draft, id.value, newBody.value))
  newBody.value = blank()
  addingBody.value = false
  triedToAdd.value = false
}

const asking = ref(false)
async function remove() {
  asking.value = false
  editor.remove((draft) => deleteAward(draft, id.value))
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
          <SourceNote :source="award.source" :lang="frame.lang" />
        </div>
      </div>

      <section class="sec">
        <header>
          <h2>{{ w('whichProjects') }}</h2>
        </header>
        <div v-for="(project, at) in linked" :key="project.id" class="row">
          <span class="thumb"
            ><img v-if="photos.url(project.photo)" :src="photos.url(project.photo)" alt=""
          /></span>
          <div class="txt">
            <b>{{ project.name }}</b>
          </div>
          <button
            class="btn quiet"
            type="button"
            @click="change((item) => toggleProject(item, project.id))"
          >
            {{ w('remove') }}
          </button>
          <button v-if="at === 0" class="btn quiet" type="button" @click="picking = true">
            {{ w('chooseProjects') }}
          </button>
        </div>
        <div v-if="!linked.length" class="row">
          <div class="txt">
            <b>{{ w('noProjectLinked') }}</b>
          </div>
          <button class="btn quiet" type="button" @click="picking = true">
            {{ w('chooseProjects') }}
          </button>
        </div>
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
              @click="stepYear(-1)"
            >
              <EditorIcon name="down" />
            </button>
            <input
              v-model="yearText"
              inputmode="numeric"
              :aria-label="w('year')"
              @change="settleYear"
            />
            <button class="iconbtn" type="button" :aria-label="w('yearLater')" @click="stepYear(1)">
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
              :problems="newBodyFound"
              @update="(side: Side, value: string) => (newBody = typed(newBody, side, value))"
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
          <h2>{{ w('onTheWebsite') }}</h2>
          <p>{{ w('onTheWebsiteHelp') }}</p>
        </header>
        <BilingualField
          id="award-title"
          :label="words.awardTitle"
          :value="award.displayTitle ?? {}"
          :lang="frame.lang"
          :problems="sides('displayTitle')"
          @update="(side: Side, value: string) => setOverrideText('displayTitle', side, value)"
        />
        <p class="small muted fieldhelp">{{ w('awardTitleHelp') }}</p>
        <BilingualField
          id="prize-lines"
          :label="words.prizeLines"
          :value="award.citation ?? {}"
          :lang="frame.lang"
          :rows="4"
          :problems="sides('citation')"
          @update="(side: Side, value: string) => setOverrideText('citation', side, value)"
        />
        <p class="small muted fieldhelp">{{ w('prizeLinesHelp') }}</p>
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
          v-bind="photos.uploads(target)"
          :lang="frame.lang"
          :removable="!!award.image"
          @add="(files) => editor.replaceFile(target, files)"
          @crop="photos.crop(award.image ?? coverFallback)"
          @remove="
            editor.remove((draft) => updateAward(draft, id, ({ image: _gone, ...item }) => item))
          "
          v-on="photos.onUploads"
        />
      </section>

      <section class="sec">
        <button class="btn del" type="button" @click="asking = true">
          <EditorIcon name="trash" />{{ w('deleteAward') }}
        </button>
      </section>
    </main>
    <PickDialog
      v-if="picking && award"
      :title="w('pickProjects')"
      :choices="projects"
      :selected="award.projects ?? []"
      :url="photos.url"
      :lang="frame.lang"
      @pick="({ id: slug }) => change((item) => toggleProject(item, slug))"
      @close="picking = false"
    >
      <template #foot>
        <button class="btn primary" type="button" @click="picking = false">{{ w('done') }}</button>
      </template>
    </PickDialog>
    <ConfirmDialog
      v-if="asking"
      :title="w('deleteTitle')"
      :body="w('deleteBodyText')"
      :ok="w('delete')"
      :cancel="w('cancel')"
      :close="w('close')"
      danger
      @ok="remove"
      @cancel="asking = false"
    />
    <CropDialog v-if="cropDialog" v-bind="cropDialog" v-on="photos.onCrop" />
  </EditorFrame>
</template>
