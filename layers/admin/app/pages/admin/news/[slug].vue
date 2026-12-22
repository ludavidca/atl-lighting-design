<script setup lang="ts">
import { MESSAGES } from '~~/shared/schema/messages'
import {
  addParagraph,
  confirmNewsTranslation,
  deleteNews,
  findNews,
  moveBlock,
  removeBlock,
  renameNews,
  setParagraph,
  setTitle,
  updateNews,
  type NewsFile,
} from '../../../logic/news'
import { fieldProblems, problemFor } from '../../../logic/publishing'
import { usePhotoTools } from '../../../services/crop'
import { useEditorPage } from '../../../services/page'
import { words, type WordKey } from '../../../words'

definePageMeta({ i18n: false, layout: false })

type Side = 'en' | 'cn'

const route = useRoute()
const { editor, frame, signInStep, onFrame, onSignIn } = useEditorPage('news', {
  to: '/admin/news',
  label: 'news',
})
const photos = usePhotoTools(editor)
const w = (key: WordKey) => words[key][editor.lang.value]

const slug = computed(() => String(route.params.slug))
const article = computed(() => editor.draft.value && findNews(editor.draft.value, slug.value))
const target = computed(() => `news:${slug.value}`)
const found = computed(() => fieldProblems(editor.found.value, `news/${slug.value}.json`))
const sides = (field: string) => ({
  en: problemFor(found.value, `${field}.en`),
  cn: problemFor(found.value, `${field}.cn`),
})
const marked = (field: string) =>
  (['en', 'cn'] as const).filter((side) =>
    article.value?.machineTranslated?.includes(`${field}.${side}`),
  )
const galleryPhotos = computed(() =>
  (article.value?.body ?? []).flatMap((block) => (block.type === 'image' ? [block.image] : [])),
)
const jobs = computed(() => editor.jobs.value.filter((job) => job.project === target.value))

function change(update: (item: NewsFile) => NewsFile) {
  editor.edit((draft) => updateNews(draft, slug.value, update))
}

function settleName() {
  const draft = editor.draft.value
  const name = article.value?.title.en
  if (!draft || name === undefined) return
  const renamed = renameNews(draft, slug.value, name)
  editor.draft.value = renamed.draft
  editor.moveJobs(target.value, `news:${renamed.slug}`)
  if (renamed.slug !== slug.value) void navigateTo(`/admin/news/${renamed.slug}`, { replace: true })
}

function setDate(event: Event) {
  const value = (event.target as HTMLInputElement).value
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) change((item) => ({ ...item, date: value }))
}

const asking = ref(false)
async function remove() {
  asking.value = false
  editor.edit((draft) => deleteNews(draft, slug.value))
  await navigateTo('/admin/news')
}
function hideInstead() {
  asking.value = false
  change((item) => ({ ...item, hidden: true }))
}
const refusalText = (problem: keyof typeof MESSAGES) => MESSAGES[problem][editor.lang.value]
</script>

<template>
  <EditorFrame v-bind="frame" v-on="onFrame">
    <template #outside>
      <SignInPanel :step="signInStep" :lang="frame.lang" v-on="onSignIn" />
    </template>
    <main v-if="!article">
      <div class="empty">
        <h2>{{ w('itemGone') }}</h2>
        <p>{{ w('itemGoneBody') }}</p>
        <NuxtLink class="btn" to="/admin/news">{{ w('news') }}</NuxtLink>
      </div>
    </main>
    <main v-else class="narrow">
      <div class="head">
        <div>
          <h1>{{ article.title[frame.lang] || w('untitledArticle') }}</h1>
        </div>
      </div>

      <section class="sec">
        <BilingualField
          id="headline"
          :label="words.headline"
          :value="article.title"
          :lang="frame.lang"
          :problems="sides('title')"
          :marked="marked('title')"
          @update="(side: Side, value: string) => change((item) => setTitle(item, side, value))"
          @confirm="(side: Side) => change((item) => confirmNewsTranslation(item, `title.${side}`))"
          @settle="(side: Side) => side === 'en' && settleName()"
        />
        <div class="field date-field">
          <label for="news-date">{{ w('date') }}</label>
          <input id="news-date" class="input" type="date" :value="article.date" @change="setDate" />
        </div>
      </section>

      <section class="sec">
        <header>
          <h2>{{ w('articleText') }}</h2>
          <p>{{ w('articleTextHelp') }}</p>
        </header>
        <ListEditor
          :items="article.body"
          :item-key="
            (block, index) => (block.type === 'image' ? block.image.id : `p${String(index)}`)
          "
          :lang="frame.lang"
          @move="(from, to) => change((item) => moveBlock(item, from, to))"
          @remove="(index) => change((item) => removeBlock(item, index))"
        >
          <template #default="{ item: block, index }">
            <BilingualField
              v-if="block.type === 'paragraph'"
              :id="`paragraph-${index}`"
              :label="words.paragraph"
              :value="block.text"
              :lang="frame.lang"
              :rows="5"
              :problems="sides(`body.${index}.text`)"
              :marked="marked(`body.${index}.text`)"
              @update="
                (side: Side, value: string) =>
                  change((item) => setParagraph(item, index, side, value))
              "
              @confirm="
                (side: Side) =>
                  change((item) => confirmNewsTranslation(item, `body.${index}.text.${side}`))
              "
            />
            <div v-else class="block-photo">
              <button
                type="button"
                class="shot"
                :aria-label="w('crop')"
                @click="photos.cropping.value = block.image"
              >
                <img v-if="photos.url(block.image)" :src="photos.url(block.image)" alt="" />
              </button>
            </div>
          </template>
        </ListEditor>
        <p class="tile-tools">
          <button class="btn quiet" type="button" @click="change(addParagraph)">
            <EditorIcon name="plus" />{{ w('addParagraph') }}
          </button>
        </p>
        <PhotoUploader
          :photos="[]"
          :urls="{}"
          :cover-id="undefined"
          :jobs="jobs"
          :retryable="jobs.filter((job) => editor.canRetry(job.key)).map((job) => job.key)"
          :lang="frame.lang"
          @add="(files) => photos.addMany(target, files)"
          @retry="(key) => editor.retry(key)"
          @dismiss="(key) => editor.removeJob(key)"
        />
        <div v-if="photos.refused.value.length" class="note bad" role="alert">
          <EditorIcon name="alert" />
          <div>
            <span>{{ w('notAdded') }}</span>
            <ul class="refused">
              <li v-for="item in photos.refused.value" :key="item.name">
                {{ item.name }}{{ w('colon') }}{{ refusalText(item.problem) }}
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section v-if="galleryPhotos.length" class="sec">
        <header>
          <h2>{{ w('listCover') }}</h2>
          <p>{{ w('listCoverHelp') }}</p>
        </header>
        <div class="tiles">
          <div v-for="image in galleryPhotos" :key="image.id" class="tile">
            <button
              class="shot"
              type="button"
              :aria-pressed="article.cover?.id === image.id"
              :aria-label="w('makeCover')"
              @click="change((item) => ({ ...item, cover: image }))"
            >
              <img v-if="photos.url(image)" :src="photos.url(image)" alt="" />
              <span v-if="article.cover?.id === image.id" class="badge"
                ><EditorIcon name="star" />{{ w('cover') }}</span
              >
            </button>
          </div>
        </div>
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
            :aria-checked="!article.hidden"
            @click="change((item) => ({ ...item, hidden: !item.hidden }))"
          >
            <i /><span>{{ article.hidden ? w('hiddenKept') : w('shownOnWebsite') }}</span>
          </button>
          <button class="btn del" type="button" @click="asking = true">
            <EditorIcon name="trash" />{{ w('deleteArticle') }}
          </button>
        </div>
      </section>
    </main>
    <ConfirmDialog
      v-if="asking && article"
      :title="w('deleteArticleTitle')"
      :body="w('deleteArticleBody')"
      :ok="w('delete')"
      :cancel="w('cancel')"
      :close="w('close')"
      :alternative="article.hidden ? undefined : w('hideInstead')"
      danger
      @ok="remove"
      @cancel="asking = false"
      @alternative="hideInstead"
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
