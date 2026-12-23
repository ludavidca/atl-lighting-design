<script setup lang="ts" generic="T">
import { moveItem, removeAt } from '../logic/lists'
import { words, type Lang, type WordKey } from '../words'

const props = withDefaults(
  defineProps<{ items: T[]; lang: Lang; layout?: 'boxes' | 'rows' | 'tiles' }>(),
  { layout: 'boxes' },
)
const emit = defineEmits<{ move: [from: number, to: number]; remove: [index: number] }>()

const w = (key: WordKey) => words[key][props.lang]
const dragging = ref<number>()
const MOVES: Record<string, number> = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }
const ITEM = { boxes: 'listedit', rows: 'listrow', tiles: 'tile' }

let made = 0
const keys = shallowRef<number[]>([])
watch(
  () => props.items.length,
  (length) => {
    const kept = keys.value.slice(0, length)
    while (kept.length < length) kept.push(made++)
    keys.value = kept
  },
  { immediate: true, flush: 'sync' },
)

function move(from: number, to: number) {
  keys.value = moveItem(keys.value, from, to)
  emit('move', from, to)
}

async function onKey(event: KeyboardEvent, index: number) {
  const step = MOVES[event.key]
  if (step === undefined) return
  event.preventDefault()
  const to = index + step
  if (to < 0 || to >= props.items.length) return
  const handle = event.currentTarget as HTMLElement
  move(index, to)
  await nextTick()
  handle.focus()
}

function onDrop(index: number) {
  if (dragging.value !== undefined && dragging.value !== index) move(dragging.value, index)
  dragging.value = undefined
}

function remove(index: number) {
  keys.value = removeAt(keys.value, index)
  emit('remove', index)
}
</script>

<template>
  <div class="itemlist" :class="{ tiles: layout === 'tiles' }">
    <div
      v-for="(item, index) in items"
      :key="keys[index]"
      class="listitem"
      :class="[ITEM[layout], { dragging: dragging === index }]"
      :draggable="layout === 'tiles'"
      @dragstart="layout === 'tiles' && (dragging = index)"
      @dragend="dragging = undefined"
      @dragover.prevent
      @drop.prevent="onDrop(index)"
    >
      <div class="grow"><slot :item="item" :index="index" /></div>
      <div class="col-acts">
        <slot name="acts" :item="item" :index="index" />
        <button
          class="iconbtn"
          type="button"
          draggable="true"
          :aria-label="w('dragOrArrows')"
          @dragstart="dragging = index"
          @keydown="onKey($event, index)"
        >
          <EditorIcon name="drag" />
        </button>
        <button class="iconbtn" type="button" :aria-label="w('removeItem')" @click="remove(index)">
          <EditorIcon name="trash" />
        </button>
      </div>
    </div>
    <slot name="end" />
  </div>
</template>
