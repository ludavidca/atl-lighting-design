<script setup lang="ts">
import type { Image } from '~~/shared/schema/content'
import type { Choice } from '../services/choices'
import { words, type Lang, type WordKey } from '../words'

const props = defineProps<{
  title: string
  choices: Choice[]
  selected?: string[]
  url: (photo: Image | undefined) => string | undefined
  lang: Lang
}>()

const emit = defineEmits<{ pick: [choice: Choice]; close: [] }>()
const MOST = 80
const w = (key: WordKey) => words[key][props.lang]
const query = ref('')
const shown = computed(() => {
  const wanted = query.value.trim().toLowerCase()
  return props.choices.filter(({ name }) => name.toLowerCase().includes(wanted)).slice(0, MOST)
})
</script>

<template>
  <EditorDialog :close="w('close')" big labelledby="picker-title" @close="emit('close')">
    <h2 id="picker-title">{{ title }}</h2>
    <div class="picktools">
      <label class="search">
        <EditorIcon name="search" />
        <input
          v-model="query"
          autofocus
          :aria-label="w('searchProjects')"
          :placeholder="w('searchProjects')"
        />
      </label>
      <slot name="tools" />
    </div>
    <div class="pickgrid">
      <button
        v-for="choice in shown"
        :key="choice.id"
        type="button"
        :aria-pressed="selected?.includes(choice.id)"
        @click="emit('pick', choice)"
      >
        <img v-if="url(choice.photo)" :src="url(choice.photo)" alt="" loading="lazy" />
        <i v-if="selected?.includes(choice.id)" class="picked"><EditorIcon name="check" /></i>
        <span>{{ choice.name }}</span>
      </button>
    </div>
    <div class="foot">
      <slot name="foot">
        <button class="btn" type="button" @click="emit('close')">{{ w('cancel') }}</button>
      </slot>
    </div>
  </EditorDialog>
</template>
