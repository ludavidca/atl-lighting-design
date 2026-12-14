<script setup lang="ts">
import type { Home, Text } from '~~/shared/schema/content'
import { listProjects } from '../../logic/editing'
import { moveItem, removeAt, replaceAt } from '../../logic/lists'
import { readPage, updatePage } from '../../logic/pages'
import { fieldProblems, problemFor } from '../../logic/publishing'
import { usePhotoTools } from '../../services/crop'
import { useEditorPage } from '../../services/page'
import { words, type WordKey } from '../../words'

definePageMeta({ i18n: false, layout: false })

type Side = 'en' | 'cn'

const { editor, frame, signInStep, onFrame, onSignIn } = useEditorPage('home')
const photos = usePhotoTools(editor)
const w = (key: WordKey) => words[key][editor.lang.value]

const home = computed(() => editor.draft.value && readPage(editor.draft.value, 'pages/home.json'))
const found = computed(() => fieldProblems(editor.found.value, 'pages/home.json'))
const sides = (field: string) => ({
  en: problemFor(found.value, `${field}.en`),
  cn: problemFor(found.value, `${field}.cn`),
})
const blank = (): Text => ({ en: '', cn: '' })
const typed = (side: Side, value: string, text: Partial<Text> | undefined): Text => ({
  ...blank(),
  ...text,
  [side]: value,
})

type DesignerText = 'name' | 'role' | 'bio' | 'caption'
const OPTIONAL: DesignerText[] = ['role', 'caption']

function setDesigner(field: DesignerText, side: Side, value: string) {
  change((page) => {
    const text = typed(side, value, page.designer[field])
    const { [field]: _old, ...rest } = page.designer
    const empty = OPTIONAL.includes(field) && !text.en.trim() && !text.cn.trim()
    return { ...page, designer: (empty ? rest : { ...rest, [field]: text }) as Home['designer'] }
  })
}

function change(update: (page: Home) => Home) {
  editor.edit((draft) => updatePage(draft, 'pages/home.json', update))
}

const projects = computed(() =>
  (editor.draft.value ? listProjects(editor.draft.value) : []).map((project) => ({
    slug: project.slug,
    name: project.title[editor.lang.value] || project.title.en,
    url: project.cover ? editor.photoUrl(project.cover) : undefined,
  })),
)
const projectName = (slug: string | undefined) =>
  projects.value.find((item) => item.slug === slug)?.name

const linking = ref<number>()
function link(slug: string) {
  const at = linking.value
  if (at === undefined) return
  change((page) => {
    const slide = page.slides[at]
    if (!slide) return page
    const { project: _old, ...rest } = slide
    return {
      ...page,
      slides: replaceAt(
        page.slides,
        at,
        slide.project === slug ? rest : { ...rest, project: slug },
      ),
    }
  })
  linking.value = undefined
}
const slideJobs = computed(() => editor.jobs.value.filter((job) => job.project === 'slide:'))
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
          :item-key="(slide, index) => `${slide.image.id}-${index}`"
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
                @click="photos.cropping.value = slide.image"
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
          :jobs="slideJobs"
          :retryable="slideJobs.filter((job) => editor.canRetry(job.key)).map((job) => job.key)"
          :lang="frame.lang"
          @add="(files) => photos.addMany('slide:', files)"
          @retry="(key) => editor.retry(key)"
          @dismiss="(key) => editor.removeJob(key)"
        />
      </section>

      <section id="h-company" class="sec">
        <header>
          <h2>{{ w('company') }}</h2>
        </header>
        <ListEditor
          :items="home.about"
          :item-key="(_, index) => `about-${index}`"
          :lang="frame.lang"
          @move="
            (from, to) => change((page) => ({ ...page, about: moveItem(page.about, from, to) }))
          "
          @remove="(index) => change((page) => ({ ...page, about: removeAt(page.about, index) }))"
        >
          <template #default="{ item, index }">
            <BilingualField
              :id="`about-${index}`"
              :label="words.aboutParagraph"
              :value="item"
              :lang="frame.lang"
              :rows="5"
              :problems="sides(`about.${index}`)"
              @update="
                (side: Side, value: string) =>
                  change((page) => ({
                    ...page,
                    about: replaceAt(page.about, index, typed(side, value, item)),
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
          :job="photos.job('home-photo:')"
          :lang="frame.lang"
          removable
          @add="(files) => photos.add('home-photo:', files)"
          @crop="photos.cropping.value = home.photo"
          @remove="change(({ photo: _gone, ...page }) => page)"
          @dismiss="editor.removeJob(photos.job('home-photo:')?.key ?? '')"
        />
      </section>

      <section id="h-values" class="sec">
        <header>
          <h2>{{ w('values') }}</h2>
          <p>{{ w('valuesHelp') }}</p>
        </header>
        <ListEditor
          :items="home.values"
          :item-key="(_, index) => `value-${index}`"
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
                      title: typed(side, value, item.title),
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
                      body: typed(side, value, item.body),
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
          @update="(side: Side, value: string) => setDesigner('name', side, value)"
        />
        <BilingualField
          id="designer-role"
          :label="words.role"
          :value="home.designer.role"
          :lang="frame.lang"
          :problems="sides('designer.role')"
          @update="(side: Side, value: string) => setDesigner('role', side, value)"
        />
        <BilingualField
          id="designer-bio"
          :label="words.biography"
          :value="home.designer.bio"
          :lang="frame.lang"
          :rows="8"
          :problems="sides('designer.bio')"
          @update="(side: Side, value: string) => setDesigner('bio', side, value)"
        />
        <SinglePhoto
          :label="w('photo')"
          :photo="home.designer.photo"
          :url="photos.url(home.designer.photo)"
          :job="photos.job('designer:')"
          :lang="frame.lang"
          removable
          @add="(files) => photos.add('designer:', files)"
          @crop="photos.cropping.value = home.designer.photo"
          @remove="
            change((page) => {
              const { photo: _gone, ...designer } = page.designer
              return { ...page, designer }
            })
          "
          @dismiss="editor.removeJob(photos.job('designer:')?.key ?? '')"
        />
        <BilingualField
          id="designer-caption"
          :label="words.caption"
          :value="home.designer.caption"
          :lang="frame.lang"
          :problems="sides('designer.caption')"
          @update="(side: Side, value: string) => setDesigner('caption', side, value)"
        />
      </section>

      <section id="h-figures" class="sec">
        <header>
          <h2>{{ w('figures') }}</h2>
        </header>
        <ListEditor
          :items="home.figures"
          :item-key="(_, index) => `figure-${index}`"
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
              <div class="field">
                <label :for="`figure-${index}`">{{ w('figure') }}</label>
                <input
                  :id="`figure-${index}`"
                  class="input"
                  :value="item.value"
                  @input="
                    (event) =>
                      change((page) => ({
                        ...page,
                        figures: replaceAt(page.figures, index, {
                          ...item,
                          value: (event.target as HTMLInputElement).value,
                        }),
                      }))
                  "
                />
              </div>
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
                        label: typed(side, value, item.label),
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
