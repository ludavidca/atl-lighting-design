<script setup lang="ts">
import { words, type Lang, type WordKey } from '../words'

const props = defineProps<{
  title: string
  projects: { slug: string; name: string; url: string | undefined }[]
  selected: string[]
  lang: Lang
}>()

const emit = defineEmits<{ toggle: [slug: string]; close: [] }>()
const w = (key: WordKey) => words[key][props.lang]
const query = ref('')
const shown = computed(() => {
  const words = query.value.trim().toLowerCase()
  return words
    ? props.projects.filter((project) => project.name.toLowerCase().includes(words))
    : props.projects
})
</script>

<template>
  <div class="scrim" @click.self="emit('close')">
    <div class="dialog big" role="dialog" aria-modal="true" aria-labelledby="picker-title">
      <button class="iconbtn x" type="button" :aria-label="w('close')" @click="emit('close')">
        <EditorIcon name="close" />
      </button>
      <h2 id="picker-title">{{ title }}</h2>
      <label class="search">
        <EditorIcon name="search" />
        <input
          v-model="query"
          :aria-label="w('searchProjects')"
          :placeholder="w('searchPlaceholder')"
        />
      </label>
      <div class="pickgrid">
        <button
          v-for="project in shown"
          :key="project.slug"
          type="button"
          :aria-pressed="selected.includes(project.slug)"
          @click="emit('toggle', project.slug)"
        >
          <img v-if="project.url" :src="project.url" alt="" loading="lazy" />
          <i v-if="selected.includes(project.slug)" class="picked"><EditorIcon name="check" /></i>
          <span>{{ project.name }}</span>
        </button>
      </div>
      <div class="foot">
        <button class="btn primary" type="button" @click="emit('close')">{{ w('done') }}</button>
      </div>
    </div>
  </div>
</template>
