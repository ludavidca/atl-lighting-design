<script setup lang="ts">
import type { Home } from '~~/shared/schema/content'
import { moveItem, removeAt, replaceAt } from '../../logic/lists'
import {
  addSlide,
  bioText,
  linkSlide,
  readPage,
  setBio,
  setDesigner,
  setPositions,
  updatePage,
  type DesignerText,
  type Position,
} from '../../logic/pages'
import { findProject } from '../../logic/editing'
import { fieldProblems, problemFor } from '../../logic/publishing'
import { blank, typed, type Side } from '../../logic/text'
import { usePhotoChoices, useProjectChoices, type Choice } from '../../services/choices'
import { usePhotoTools } from '../../services/crop'
import { focusNewest, useEditorPage } from '../../services/page'
import { words, type WordKey } from '../../words'

definePageMeta({ i18n: false, layout: false })

const { editor, frame, signInStep, onFrame, onSignIn } = useEditorPage('home')
const photos = usePhotoTools(editor)
const { cropDialog } = photos
const w = (key: WordKey) => words[key][editor.lang.value]

const home = computed(() => editor.draft.value && readPage(editor.draft.value, 'pages/home.json'))
const found = computed(() => fieldProblems(editor.found.value, 'pages/home.json'))
const sides = (field: string) => ({
  en: problemFor(found.value, `${field}.en`),
  cn: problemFor(found.value, `${field}.cn`),
})
function change(update: (page: Home) => Home, run = editor.edit) {
  run((draft) => updatePage(draft, 'pages/home.json', update))
}
const remove = (update: (page: Home) => Home) => {
  change(update, editor.remove)
}
const changeDesigner = (field: DesignerText, side: Side, value: string) => {
  change((page) => setDesigner(page, field, side, value))
}

const projects = useProjectChoices(editor)
const projectName = (slug: string | undefined) =>
  projects.value.find((item) => item.id === slug)?.name

const linking = ref<number>()
function link(project: string | undefined) {
  const at = linking.value
  if (at !== undefined) change((page) => linkSlide(page, at, project))
  linking.value = undefined
}

const allPhotos = usePhotoChoices(editor)
const addingSlide = ref(false)
const slideUploads = computed(() => photos.uploads('slide:'))
function pickSlide({ photo, project }: Choice) {
  addingSlide.value = false
  if (!photo || !editor.draft.value) return
  const hidden = findProject(editor.draft.value, project)?.hidden
  change((page) => addSlide(page, photo, hidden ? undefined : project))
}
function uploadSlides(files: FileList | null | undefined) {
  addingSlide.value = false
  if (files?.length) editor.addFiles('slide:', [...files])
}

function addParagraph() {
  change((page) => ({ ...page, about: [...page.about, blank()] }))
  void focusNewest('h-company')
}
function addValue() {
  change((page) => ({ ...page, values: [...page.values, { title: blank(), body: blank() }] }))
  void focusNewest('h-values')
}
const typing = ref<Partial<Record<Side, string>>>({})
function typeBio(side: Side, value: string) {
  typing.value = { ...typing.value, [side]: value }
  change((page) => setBio(page, side, value))
}
function settleBio(side: Side) {
  const { [side]: _done, ...rest } = typing.value
  typing.value = rest
}
function addPosition() {
  change((page) => setPositions(page, (list) => [...list, { organisation: '', title: '' }]))
  void focusNewest('h-positions')
}
const changePositions = (update: (list: Position[]) => Position[], run = editor.edit) => {
  change((page) => setPositions(page, update), run)
}
function addFigure() {
  change((page) => ({ ...page, figures: [...page.figures, { value: '', label: blank() }] }))
  void focusNewest('h-figures')
}
</script>

<template>
  <EditorFrame v-bind="frame" v-on="onFrame">
    <template #outside>
      <SignInPanel :step="signInStep" :lang="frame.lang" v-on="onSignIn" />
    </template>
    <main v-if="home" class="narrow">
      <div class="head">
        <div>
          <h1>{{ w('home') }}</h1>
          <p class="lede">{{ w('homeHelp') }}</p>
        </div>
      </div>
      <JumpBar
        :label="w('onThisPage')"
        :sections="[
          { id: 'h-slides', label: w('slideshow') },
          { id: 'h-company', label: w('company') },
          { id: 'h-values', label: w('values') },
          { id: 'h-designer', label: w('designerShort') },
          { id: 'h-positions', label: w('positionsShort') },
          { id: 'h-figures', label: w('figures') },
        ]"
      />

      <section id="h-slides" class="sec">
        <header>
          <h2>{{ w('slideshow') }}</h2>
          <p>{{ w('slideshowHelp') }}</p>
        </header>
        <ListEditor
          :items="home.slides"
          layout="tiles"
          :lang="frame.lang"
          @move="
            (from, to) => change((page) => ({ ...page, slides: moveItem(page.slides, from, to) }))
          "
          @remove="(index) => remove((page) => ({ ...page, slides: removeAt(page.slides, index) }))"
        >
          <template #default="{ item: slide, index }">
            <button
              class="shot"
              type="button"
              :aria-label="`${w('cropPhoto')} ${String(index + 1)}`"
              @click="photos.crop(slide.image)"
            >
              <img
                v-if="photos.url(slide.image)"
                :src="photos.url(slide.image)"
                alt=""
                draggable="false"
              />
              <span class="num">{{ index + 1 }}</span>
            </button>
          </template>
          <template #acts="{ item: slide, index }">
            <button
              class="btn quiet tile-name"
              type="button"
              :title="projectName(slide.project)"
              @click="linking = index"
            >
              <span>{{ projectName(slide.project) ?? w('linkProject') }}</span>
            </button>
            <button
              class="iconbtn"
              type="button"
              :aria-label="w('crop')"
              @click="photos.crop(slide.image)"
            >
              <EditorIcon name="crop" />
            </button>
          </template>
          <template #end>
            <UploadTile
              v-for="job in slideUploads.jobs"
              :key="job.key"
              :job="job"
              :retryable="slideUploads.retryable.includes(job.key)"
              :lang="frame.lang"
              @retry="photos.onUploads.retry(job.key)"
              @dismiss="photos.onUploads.dismiss(job.key)"
            />
            <button
              class="drop"
              type="button"
              @click="addingSlide = true"
              @dragover.prevent
              @drop.prevent="uploadSlides($event.dataTransfer?.files)"
            >
              <EditorIcon name="plus" />
              <b>{{ w('addSlide') }}</b>
              <small>{{ w('fromProjectOrUpload') }}</small>
            </button>
          </template>
        </ListEditor>
      </section>

      <section id="h-company" class="sec">
        <header>
          <h2>{{ w('company') }}</h2>
          <button class="btn quiet" type="button" @click="addParagraph">
            <EditorIcon name="plus" />{{ w('addParagraph') }}
          </button>
        </header>
        <ListEditor
          :items="home.about"
          :lang="frame.lang"
          @move="
            (from, to) => change((page) => ({ ...page, about: moveItem(page.about, from, to) }))
          "
          @remove="(index) => remove((page) => ({ ...page, about: removeAt(page.about, index) }))"
        >
          <template #default="{ item, index }">
            <BilingualField
              :id="`about-${index}`"
              :label="words.paragraph"
              :value="item"
              :lang="frame.lang"
              :rows="5"
              :problems="sides(`about.${index}`)"
              @update="
                (side: Side, value: string) =>
                  change((page) => ({
                    ...page,
                    about: replaceAt(page.about, index, typed(item, side, value)),
                  }))
              "
            />
          </template>
        </ListEditor>
        <SinglePhoto
          :label="w('companyPhoto')"
          :photo="home.photo"
          :url="photos.url(home.photo)"
          v-bind="photos.uploads('home-photo:')"
          :lang="frame.lang"
          removable
          @add="(files) => editor.replaceFile('home-photo:', files)"
          @crop="photos.crop(home.photo)"
          @remove="remove(({ photo: _gone, ...page }) => page)"
          v-on="photos.onUploads"
        />
      </section>

      <section id="h-values" class="sec">
        <header>
          <h2>{{ w('values') }}</h2>
          <button class="btn quiet" type="button" @click="addValue">
            <EditorIcon name="plus" />{{ w('addValue') }}
          </button>
        </header>
        <ListEditor
          :items="home.values"
          :lang="frame.lang"
          @move="
            (from, to) => change((page) => ({ ...page, values: moveItem(page.values, from, to) }))
          "
          @remove="(index) => remove((page) => ({ ...page, values: removeAt(page.values, index) }))"
        >
          <template #default="{ item, index }">
            <BilingualField
              :id="`value-${index}-title`"
              :label="words.valueHeading"
              :value="item.title"
              :lang="frame.lang"
              :problems="sides(`values.${index}.title`)"
              @update="
                (side: Side, value: string) =>
                  change((page) => ({
                    ...page,
                    values: replaceAt(page.values, index, {
                      ...item,
                      title: typed(item.title, side, value),
                    }),
                  }))
              "
            />
            <BilingualField
              :id="`value-${index}-body`"
              :label="words.valueText"
              :value="item.body"
              :lang="frame.lang"
              :rows="3"
              :problems="sides(`values.${index}.body`)"
              @update="
                (side: Side, value: string) =>
                  change((page) => ({
                    ...page,
                    values: replaceAt(page.values, index, {
                      ...item,
                      body: typed(item.body, side, value),
                    }),
                  }))
              "
            />
          </template>
        </ListEditor>
      </section>

      <section id="h-designer" class="sec">
        <header>
          <h2>{{ w('designer') }}</h2>
        </header>
        <BilingualField
          id="designer-name"
          :label="words.personName"
          :value="home.designer.name"
          :lang="frame.lang"
          :problems="sides('designer.name')"
          @update="(side: Side, value: string) => changeDesigner('name', side, value)"
        />
        <BilingualField
          id="designer-role"
          :label="words.role"
          :value="home.designer.role"
          :lang="frame.lang"
          :problems="sides('designer.role')"
          @update="(side: Side, value: string) => changeDesigner('role', side, value)"
        />
        <BilingualField
          id="designer-bio"
          :label="words.biographyEnglish"
          :side-labels="{ en: words.biographyEnglish, cn: words.biographyChinese }"
          :value="{ ...bioText(home), ...typing }"
          :lang="frame.lang"
          :rows="8"
          :problems="sides('designer.bio')"
          @update="typeBio"
          @settle="settleBio"
        />
        <SinglePhoto
          :label="w('photo')"
          :photo="home.designer.photo"
          :url="photos.url(home.designer.photo)"
          v-bind="photos.uploads('designer:')"
          :lang="frame.lang"
          removable
          @add="(files) => editor.replaceFile('designer:', files)"
          @crop="photos.crop(home.designer.photo)"
          @remove="
            remove((page) => {
              const { photo: _gone, ...designer } = page.designer
              return { ...page, designer }
            })
          "
          v-on="photos.onUploads"
        />
        <BilingualField
          id="designer-caption"
          :label="words.caption"
          :value="home.designer.caption"
          :lang="frame.lang"
          :problems="sides('designer.caption')"
          @update="(side: Side, value: string) => changeDesigner('caption', side, value)"
        />
      </section>

      <section id="h-positions" class="sec">
        <header>
          <h2>{{ w('positions') }}</h2>
          <button class="btn quiet" type="button" @click="addPosition">
            <EditorIcon name="plus" />{{ w('addPosition') }}
          </button>
        </header>
        <ListEditor
          :items="home.designer.positions?.cn ?? []"
          layout="rows"
          :lang="frame.lang"
          @move="(from, to) => changePositions((list) => moveItem(list, from, to))"
          @remove="(index) => changePositions((list) => removeAt(list, index), editor.remove)"
        >
          <template #default="{ item, index }">
            <div class="pair">
              <PlainField
                :id="`position-${index}`"
                :label="w('organisation')"
                :value="item.organisation"
                :problem="problemFor(found, `designer.positions.cn.${index}.organisation`)"
                :lang="frame.lang"
                @update="
                  (organisation) =>
                    changePositions((list) => replaceAt(list, index, { ...item, organisation }))
                "
              />
              <PlainField
                :id="`position-${index}-title`"
                :label="w('positionTitle')"
                :value="item.title"
                :problem="problemFor(found, `designer.positions.cn.${index}.title`)"
                :lang="frame.lang"
                @update="
                  (title) => changePositions((list) => replaceAt(list, index, { ...item, title }))
                "
              />
            </div>
          </template>
        </ListEditor>
      </section>

      <section id="h-figures" class="sec">
        <header>
          <h2>{{ w('figures') }}</h2>
          <button class="btn quiet" type="button" @click="addFigure">
            <EditorIcon name="plus" />{{ w('addFigure') }}
          </button>
        </header>
        <ListEditor
          :items="home.figures"
          layout="rows"
          :lang="frame.lang"
          @move="
            (from, to) => change((page) => ({ ...page, figures: moveItem(page.figures, from, to) }))
          "
          @remove="
            (index) => remove((page) => ({ ...page, figures: removeAt(page.figures, index) }))
          "
        >
          <template #default="{ item, index }">
            <div class="figure-row">
              <PlainField
                :id="`figure-${index}`"
                :label="w('figure')"
                :value="item.value"
                :problem="problemFor(found, `figures.${index}.value`)"
                :lang="frame.lang"
                @update="
                  (value) =>
                    change((page) => ({
                      ...page,
                      figures: replaceAt(page.figures, index, { ...item, value }),
                    }))
                "
              />
              <BilingualField
                :id="`figure-${index}-label`"
                :label="words.figureLabel"
                :value="item.label"
                :lang="frame.lang"
                :problems="sides(`figures.${index}.label`)"
                @update="
                  (side: Side, value: string) =>
                    change((page) => ({
                      ...page,
                      figures: replaceAt(page.figures, index, {
                        ...item,
                        label: typed(item.label, side, value),
                      }),
                    }))
                "
              />
            </div>
          </template>
        </ListEditor>
      </section>
    </main>
    <PickDialog
      v-if="linking !== undefined && home"
      :title="w('pickSlideProject')"
      :choices="projects"
      :selected="[home.slides[linking]?.project ?? '']"
      :url="photos.url"
      :lang="frame.lang"
      @pick="({ id }) => link(id)"
      @close="linking = undefined"
    >
      <template #foot>
        <button class="btn quiet left" type="button" @click="link(undefined)">
          {{ w('noProjectLinked') }}
        </button>
        <button class="btn" type="button" @click="linking = undefined">{{ w('cancel') }}</button>
      </template>
    </PickDialog>
    <PickDialog
      v-if="addingSlide"
      :title="w('addSlideTitle')"
      :choices="allPhotos"
      :url="photos.url"
      :lang="frame.lang"
      @pick="pickSlide"
      @close="addingSlide = false"
    >
      <template #tools>
        <label class="btn primary">
          <EditorIcon name="upload" />{{ w('uploadNewPhoto') }}
          <input
            type="file"
            class="sr"
            accept="image/jpeg,image/png,image/webp,image/tiff"
            multiple
            @change="uploadSlides(($event.target as HTMLInputElement).files)"
          />
        </label>
      </template>
    </PickDialog>
    <CropDialog v-if="cropDialog" v-bind="cropDialog" v-on="photos.onCrop" />
  </EditorFrame>
</template>
