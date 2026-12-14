<script setup lang="ts">
import { words, type Lang, type WordKey } from '../words'

export interface CardView {
  slug: string
  to: string
  title: string
  detail: string
  cover: string | undefined
  hidden: boolean
  state: 'new' | 'changed' | 'live'
  missing: 'en' | 'cn' | undefined
  machine: boolean
}

const props = defineProps<{ card: CardView; lang: Lang }>()
const w = (key: WordKey) => words[key][props.lang]
</script>

<template>
  <article class="card" :class="{ off: card.hidden }">
    <NuxtLink class="shot" :to="card.to" draggable="false" :aria-label="card.title">
      <img v-if="card.cover" :src="card.cover" alt="" loading="lazy" draggable="false" />
    </NuxtLink>
    <div class="body">
      <div class="txt">
        <b>{{ card.title }}</b>
        <span>{{ card.detail }}</span>
        <div class="flags">
          <span v-if="card.hidden" class="muted"
            ><EditorIcon name="eyeOff" />{{ w('hidden') }}</span
          >
          <span v-if="card.state === 'new'" class="soft"
            ><EditorIcon name="publish" />{{ w('newNotLive') }}</span
          >
          <span v-else-if="card.state === 'changed'" class="soft"
            ><EditorIcon name="publish" />{{ w('changedNotLive') }}</span
          >
          <span v-if="card.missing" class="warn">
            <EditorIcon name="warn" />{{ card.missing === 'en' ? w('noEnglish') : w('noChinese') }}
          </span>
          <span v-if="card.machine" class="warn"
            ><EditorIcon name="warn" />{{ w('machineTranslated') }}</span
          >
        </div>
      </div>
    </div>
  </article>
</template>
