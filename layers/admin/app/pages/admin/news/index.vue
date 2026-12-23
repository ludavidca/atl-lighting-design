<script setup lang="ts">
import { newsDate } from '~~/app/composables/useNews'
import { addNews, listNews, localDay, newsPath } from '../../../logic/news'
import { useEditorPage } from '../../../services/page'
import { words, type WordKey } from '../../../words'

definePageMeta({ i18n: false, layout: false })

const { editor, frame, signInStep, onFrame, onSignIn } = useEditorPage('news')
const w = (key: WordKey) => words[key][editor.lang.value]

const news = computed(() => (editor.draft.value ? listNews(editor.draft.value) : []))

function state(slug: string): 'new' | 'changed' | 'live' {
  const draft = editor.draft.value
  const path = newsPath(slug)
  if (!draft?.base.files[path]) return 'new'
  return Object.hasOwn(draft.edits, path) ? 'changed' : 'live'
}

async function add() {
  const added = editor.editWith((draft) => addNews(draft, localDay(new Date())))
  if (added) await navigateTo(`/admin/news/${added.slug}`)
}
</script>

<template>
  <EditorFrame v-bind="frame" v-on="onFrame">
    <template #outside>
      <SignInPanel :step="signInStep" :lang="frame.lang" v-on="onSignIn" />
    </template>
    <main class="narrow">
      <div class="head">
        <div>
          <h1>{{ w('news') }}</h1>
          <p class="lede">{{ w('newsHelp') }}</p>
        </div>
        <div class="acts">
          <button class="btn primary" type="button" @click="add">
            <EditorIcon name="plus" />{{ w('newArticle') }}
          </button>
        </div>
      </div>
      <div v-if="news.length" class="list">
        <NuxtLink
          v-for="item in news"
          :key="item.slug"
          class="row"
          :to="`/admin/news/${item.slug}`"
        >
          <span class="thumb">
            <img
              v-if="item.cover && editor.photoUrl(item.cover)"
              :src="editor.photoUrl(item.cover)"
              alt=""
              loading="lazy"
            />
            <EditorIcon v-else name="news" />
          </span>
          <span class="txt">
            <b>{{ item.title[frame.lang] || item.title.en || w('untitledArticle') }}</b>
            <span>{{ newsDate(item.date, frame.lang) }}</span>
            <span class="flags">
              <span v-if="item.hidden" class="muted"
                ><EditorIcon name="eyeOff" />{{ w('hidden') }}</span
              >
              <span v-if="state(item.slug) === 'new'" class="warn">{{ w('newNotLive') }}</span>
              <span v-else-if="state(item.slug) === 'changed'" class="warn">{{
                w('changedNotLive')
              }}</span>
              <span v-if="item.machineTranslated?.length" class="warn"
                ><EditorIcon name="warn" />{{ w('machineTranslated') }}</span
              >
            </span>
          </span>
          <EditorIcon name="right" />
        </NuxtLink>
      </div>
      <div v-else class="empty">
        <h2>{{ w('noNews') }}</h2>
        <p>{{ w('noNewsBody') }}</p>
        <button class="btn primary" type="button" @click="add">
          <EditorIcon name="plus" />{{ w('newArticle') }}
        </button>
      </div>
    </main>
  </EditorFrame>
</template>
