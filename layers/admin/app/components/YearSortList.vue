<script setup lang="ts" generic="T extends { slug: string }">
import { words, type Lang, type WordKey } from '../words'

const props = defineProps<{
  groups: { year: number | null; items: T[] }[]
  lang: Lang
  sortable: boolean
  unit?: 'projects' | 'awards'
}>()

const emit = defineEmits<{ move: [slug: string, year: number | null, index: number] }>()

const w = (key: WordKey) => words[key][props.lang]
const dragged = ref<string>()
const target = ref<{ year: number | null; index: number }>()

function over(year: number | null, index: number) {
  if (dragged.value) target.value = { year, index }
}

function drop() {
  const slug = dragged.value
  const to = target.value
  dragged.value = undefined
  target.value = undefined
  if (!slug || !to) return
  const group = props.groups.find((item) => item.year === to.year)
  const from = group?.items.findIndex((item) => item.slug === slug) ?? -1
  const index = from !== -1 && from < to.index ? to.index - 1 : to.index
  emit('move', slug, to.year, index)
}

const UNITS = {
  projects: { one: 'projectOne', many: 'projectsCount' },
  awards: { one: 'awardOne', many: 'awardsCount' },
} as const satisfies Record<string, { one: WordKey; many: WordKey }>

function count(n: number) {
  const unit = UNITS[props.unit ?? 'projects']
  return props.lang === 'cn'
    ? `${String(n)} ${w(unit.many)}`
    : `${String(n)} ${n === 1 ? w(unit.one) : w(unit.many)}`
}
</script>

<template>
  <div>
    <section v-for="group in groups" :key="group.year ?? 'none'" class="year">
      <header>
        <h2 :class="{ none: group.year === null }">{{ group.year ?? w('noYear') }}</h2>
        <p>{{ count(group.items.length) }}</p>
        <p v-if="group.year === null" class="warn">{{ w('fillYear') }}</p>
      </header>
      <div
        :class="[unit === 'awards' ? 'award-list' : 'cards', { over: target?.year === group.year }]"
        @dragover.prevent="target?.year === group.year || over(group.year, group.items.length)"
        @drop.prevent="drop"
      >
        <div
          v-for="(item, index) in group.items"
          :key="item.slug"
          class="sortable"
          :class="{ dragging: dragged === item.slug }"
          :draggable="sortable"
          :data-slug="item.slug"
          @dragstart="dragged = item.slug"
          @dragend="dragged = undefined"
          @dragover.prevent.stop="over(group.year, index)"
          @drop.prevent.stop="drop"
        >
          <slot name="card" :item="item" />
        </div>
      </div>
    </section>
  </div>
</template>
