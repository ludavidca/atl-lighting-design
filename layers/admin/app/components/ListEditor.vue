<script setup lang="ts" generic="T">
import { words, type Lang, type WordKey } from '../words'

const props = defineProps<{ items: T[]; itemKey: (item: T, index: number) => string; lang: Lang }>()
const emit = defineEmits<{ move: [from: number, to: number]; remove: [index: number] }>()

const w = (key: WordKey) => words[key][props.lang]
const dragging = ref<number>()
const MOVES: Record<string, number> = { ArrowUp: -1, ArrowDown: 1 }

function onKey(event: KeyboardEvent, index: number) {
  const step = MOVES[event.key]
  if (step === undefined) return
  event.preventDefault()
  const to = index + step
  if (to >= 0 && to < props.items.length) emit('move', index, to)
}

function onDrop(index: number) {
  if (dragging.value !== undefined && dragging.value !== index) emit('move', dragging.value, index)
  dragging.value = undefined
}
</script>

<template>
  <div>
    <div
      v-for="(item, index) in items"
      :key="itemKey(item, index)"
      class="listedit"
      :class="{ dragging: dragging === index }"
      @dragover.prevent
      @drop.prevent="onDrop(index)"
    >
      <div class="grow"><slot :item="item" :index="index" /></div>
      <div class="col-acts">
        <button
          class="iconbtn"
          type="button"
          draggable="true"
          :aria-label="w('dragOrArrows')"
          @dragstart="dragging = index"
          @dragend="dragging = undefined"
          @keydown="onKey($event, index)"
        >
          <EditorIcon name="drag" />
        </button>
        <button
          class="iconbtn"
          type="button"
          :aria-label="w('removeItem')"
          @click="emit('remove', index)"
        >
          <EditorIcon name="trash" />
        </button>
      </div>
    </div>
  </div>
</template>
