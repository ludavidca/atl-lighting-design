<script setup lang="ts">
import type { Image } from '~~/shared/schema/content'
import type { Job } from '../logic/uploads'
import { words, type Lang, type WordKey } from '../words'

const props = defineProps<{
  photos: Image[]
  urls: Record<string, string | undefined>
  coverId: string | undefined
  jobs: Job[]
  retryable: string[]
  lang: Lang
}>()

const emit = defineEmits<{
  add: [files: File[]]
  move: [from: number, to: number]
  cover: [id: string]
  remove: [id: string]
  open: [id: string]
  retry: [key: string]
  dismiss: [key: string]
}>()

const w = (key: WordKey) => words[key][props.lang]
const dragging = ref<number>()
const over = ref(false)

const MOVES: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }

function onKey(event: KeyboardEvent, index: number) {
  const step = MOVES[event.key]
  if (step === undefined) return
  event.preventDefault()
  const to = index + step
  if (to >= 0 && to < props.photos.length) emit('move', index, to)
}

function onDrop(index: number) {
  if (dragging.value !== undefined && dragging.value !== index) emit('move', dragging.value, index)
  dragging.value = undefined
}

function chosen(event: Event) {
  const input = event.target as HTMLInputElement
  emit('add', [...(input.files ?? [])])
  input.value = ''
}

function dropped(event: DragEvent) {
  over.value = false
  const files = [...(event.dataTransfer?.files ?? [])]
  if (files.length) emit('add', files)
}
</script>

<template>
  <div :class="{ tiles: photos.length || jobs.length }">
    <div
      v-for="(photo, index) in photos"
      :key="photo.id"
      class="tile"
      :class="{ dragging: dragging === index }"
      draggable="true"
      @dragstart="dragging = index"
      @dragend="dragging = undefined"
      @dragover.prevent
      @drop.prevent="onDrop(index)"
    >
      <button
        class="shot"
        type="button"
        :aria-label="`${w('openPhoto')} ${String(index + 1)}`"
        @click="emit('open', photo.id)"
      >
        <img v-if="urls[photo.id]" :src="urls[photo.id]" alt="" loading="lazy" draggable="false" />
        <span v-if="coverId === photo.id" class="badge"
          ><EditorIcon name="star" />{{ w('cover') }}</span
        >
        <span class="num">{{ index + 1 }}</span>
      </button>
      <div class="acts">
        <span v-if="coverId === photo.id" class="small muted">{{ w('coverShown') }}</span>
        <button v-else class="btn quiet" type="button" @click="emit('cover', photo.id)">
          {{ w('makeCover') }}
        </button>
        <span class="tile-tools">
          <button
            class="grip"
            type="button"
            :aria-label="w('dragOrArrows')"
            @keydown="onKey($event, index)"
          >
            <EditorIcon name="drag" />
          </button>
          <button
            class="iconbtn"
            type="button"
            :aria-label="w('deletePhoto')"
            @click="emit('remove', photo.id)"
          >
            <EditorIcon name="trash" />
          </button>
        </span>
      </div>
    </div>
    <UploadTile
      v-for="job in jobs"
      :key="job.key"
      :job="job"
      :retryable="retryable.includes(job.key)"
      :lang="lang"
      @retry="emit('retry', job.key)"
      @dismiss="emit('dismiss', job.key)"
    />
    <label
      class="drop"
      :class="{ big: !photos.length && !jobs.length, over }"
      @dragover.prevent="over = true"
      @dragleave="over = false"
      @drop.prevent="dropped"
    >
      <EditorIcon name="upload" />
      <b>{{ w('addPhotos') }}</b>
      <small
        >{{ photos.length ? w('clickOrDrop') : w('clickOrDropMany') }}<br />{{
          w('photoTypes')
        }}</small
      >
      <input
        type="file"
        class="sr"
        accept="image/jpeg,image/png,image/webp,image/tiff"
        multiple
        @change="chosen"
      />
    </label>
  </div>
</template>
