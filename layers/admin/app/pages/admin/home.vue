<script setup lang="ts">
import type { Home } from '~~/shared/schema/content'
import { moveItem, removeAt, replaceAt } from '../../logic/lists'
import {
  readPage,
  setDesigner,
  toggleSlideProject,
  updatePage,
  type DesignerText,
} from '../../logic/pages'
import { fieldProblems, problemFor } from '../../logic/publishing'
import { blank, typed, type Side } from '../../logic/text'
import { useProjectChoices } from '../../services/choices'
import { usePhotoTools } from '../../services/crop'
import { useEditorPage } from '../../services/page'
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
function change(update: (page: Home) => Home) {
  editor.edit((draft) => updatePage(draft, 'pages/home.json', update))
}
const changeDesigner = (field: DesignerText, side: Side, value: string) => {
  change((page) => setDesigner(page, field, side, value))
}

const projects = useProjectChoices(editor)
const projectName = (slug: string | undefined) =>
  projects.value.find((item) => item.slug === slug)?.name

const linking = ref<number>()
function link(slug: string) {
  const at = linking.value
  if (at !== undefined) change((page) => toggleSlideProject(page, at, slug))
  linking.value = undefined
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

      <section id="h-slides" class="sec">
        <header>
          <h2>{{ w('slideshow') }}</h2>
          <p>{{ w('slideshowHelp') }}</p>
        </header>
        <ListEditor
          :items="home.slides"
          :lang="frame.lang"
          @move="
            (from, to) => change((page) => ({ ...page, slides: moveItem(page.slides, from, to) }))
          "
          @remove="(index) => change((page) => ({ ...page, slides: removeAt(page.slides, index) }))"
        >
          <template #default="{ item: slide, index }">
            <div class="slide-row">
              <button
                class="block-photo"
                type="button"
                :aria-label="w('crop')"
                @click="photos.crop(slide.image)"
              >
                <img v-if="photos.url(slide.image)" :src="photos.url(slide.image)" alt="" />
              </button>
              <div>
                <p class="small">
                  {{ index + 1 }} · {{ projectName(slide.project) ?? w('noProjectLinked') }}
                </p>
                <button class="btn quiet" type="button" @click="linking = index">
                  <EditorIcon name="edit" />{{ w('linkProject') }}
                </button>
              </div>
            </div>
          </template>
        </ListEditor>
        <PhotoUploader
          :photos="[]"
          :urls="{}"
          :cover-id="undefined"
          v-bind="photos.uploads('slide:')"
          :lang="frame.lang"
          @add="(files) => editor.addFiles('slide:', files)"
          v-on="photos.onUploads"
        />
      </section>

      <section id="h-company" class="sec">
        <header>
          <h2>{{ w('company') }}</h2>
        </header>
        <ListEditor
          :items="home.about"
          :lang="frame.lang"
          @move="
            (from, to) => change((page) => ({ ...page, about: moveItem(page.about, from, to) }))
          "
          @remove="(index) => change((page) => ({ ...page, about: removeAt(page.about, index) }))"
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
        <p>
          <button
            class="btn quiet"
            type="button"
            @click="change((page) => ({ ...page, about: [...page.about, blank()] }))"
          >
            <EditorIcon name="plus" />{{ w('addParagraph') }}
          </button>
        </p>
        <SinglePhoto
          :label="w('companyPhoto')"
          :photo="home.photo"
          :url="photos.url(home.photo)"
          v-bind="photos.uploads('home-photo:')"
          :lang="frame.lang"
          removable
          @add="(files) => editor.replaceFile('home-photo:', files)"
          @crop="photos.crop(home.photo)"
          @remove="change(({ photo: _gone, ...page }) => page)"
          v-on="photos.onUploads"
        />
      </section>

      <section id="h-values" class="sec">
        <header>
          <h2>{{ w('values') }}</h2>
          <p>{{ w('valuesHelp') }}</p>
        </header>
        <ListEditor
          :items="home.values"
          :lang="frame.lang"
          @move="
            (from, to) => change((page) => ({ ...page, values: moveItem(page.values, from, to) }))
          "
          @remove="(index) => change((page) => ({ ...page, values: removeAt(page.values, index) }))"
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
        <p>
          <button
            class="btn quiet"
            type="button"
            @click="
              change((page) => ({
                ...page,
                values: [...page.values, { title: blank(), body: blank() }],
              }))
            "
          >
            <EditorIcon name="plus" />{{ w('addValue') }}
          </button>
        </p>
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
          :label="words.biography"
          :value="home.designer.bio"
          :lang="frame.lang"
          :rows="8"
          :problems="sides('designer.bio')"
          @update="(side: Side, value: string) => changeDesigner('bio', side, value)"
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
            change((page) => {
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

      <section id="h-figures" class="sec">
        <header>
          <h2>{{ w('figures') }}</h2>
        </header>
        <ListEditor
          :items="home.figures"
          :lang="frame.lang"
          @move="
            (from, to) => change((page) => ({ ...page, figures: moveItem(page.figures, from, to) }))
          "
          @remove="
            (index) => change((page) => ({ ...page, figures: removeAt(page.figures, index) }))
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
        <p>
          <button
            class="btn quiet"
            type="button"
            @click="
              change((page) => ({
                ...page,
                figures: [...page.figures, { value: '', label: blank() }],
              }))
            "
          >
            <EditorIcon name="plus" />{{ w('addFigure') }}
          </button>
        </p>
      </section>
    </main>
    <ProjectPicker
      v-if="linking !== undefined && home"
      :title="w('pickOneProject')"
      :projects="projects"
      :selected="home.slides[linking]?.project ? [home.slides[linking]?.project ?? ''] : []"
      :lang="frame.lang"
      @toggle="link"
      @close="linking = undefined"
    />
    <CropDialog v-if="cropDialog" v-bind="cropDialog" v-on="photos.onCrop" />
  </EditorFrame>
</template>
