<script setup lang="ts">
import type { Image } from '~~/shared/schema/content'
import { fill, words, type Lang, type WordKey } from '../words'

const props = defineProps<{
  photos: Image[]
  index: number
  coverId: string | undefined
  url: string | undefined
  lang: Lang
}>()
const emit = defineEmits<{
  show: [index: number]
  move: [from: number, to: number]
  crop: []
  cover: []
  remove: []
  close: []
}>()

const w = (key: WordKey) => words[key][props.lang]
const last = computed(() => props.photos.length - 1)
const photo = computed(() => props.photos[props.index])
</script>

<template>
  <div class="scrim" @click.self="emit('close')">
    <div
      v-if="photo"
      class="dialog big"
      role="dialog"
      aria-modal="true"
      :aria-label="w('photos')"
      @keydown.esc="emit('close')"
    >
      <h2>{{ fill(w('photoOf'), { n: index + 1, total: photos.length }) }}</h2>
      <div class="sheet-photo">
        <img v-if="url" :src="url" alt="" />
      </div>
      <div class="body sheet-nav">
        <span>
          <button
            class="iconbtn"
            type="button"
            :aria-label="w('previousPhoto')"
            :disabled="index === 0"
            @click="emit('show', index - 1)"
          >
            <EditorIcon name="left" />
          </button>
          <button
            class="iconbtn"
            type="button"
            :aria-label="w('nextPhoto')"
            :disabled="index === last"
            @click="emit('show', index + 1)"
          >
            <EditorIcon name="right" />
          </button>
        </span>
        <span>
          <button
            class="btn"
            type="button"
            :disabled="index === 0"
            @click="emit('move', index, index - 1)"
          >
            <EditorIcon name="up" />{{ w('moveEarlier') }}
          </button>
          <button
            class="btn"
            type="button"
            :disabled="index === last"
            @click="emit('move', index, index + 1)"
          >
            <EditorIcon name="down" />{{ w('moveLater') }}
          </button>
        </span>
      </div>
      <div class="foot">
        <button class="btn left" type="button" @click="emit('crop')">
          <EditorIcon name="crop" />{{ w('crop') }}
        </button>
        <button v-if="coverId !== photo.id" class="btn" type="button" @click="emit('cover')">
          <EditorIcon name="star" />{{ w('makeCover') }}
        </button>
        <button class="btn del" type="button" @click="emit('remove')">
          <EditorIcon name="trash" />{{ w('delete') }}
        </button>
        <button class="btn primary" type="button" @click="emit('close')">{{ w('done') }}</button>
      </div>
      <button class="iconbtn x" type="button" :aria-label="w('close')" @click="emit('close')">
        <EditorIcon name="close" />
      </button>
    </div>
  </div>
</template>
