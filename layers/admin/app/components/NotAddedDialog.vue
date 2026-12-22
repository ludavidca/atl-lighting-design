<script setup lang="ts">
import type { NotAdded } from '../logic/uploads'
import { words, type Lang, type WordKey } from '../words'

const props = defineProps<{ files: NotAdded[]; lang: Lang }>()
const emit = defineEmits<{ close: [] }>()
const w = (key: WordKey) => words[key][props.lang]
</script>

<template>
  <EditorDialog :close="w('close')" labelledby="refused-title" @close="emit('close')">
    <h2 id="refused-title">{{ w('notAdded') }}</h2>
    <div class="body">
      <div v-for="(file, index) in files" :key="index" class="row">
        <span class="warn"><EditorIcon name="warn" /></span>
        <div class="txt">
          <b>{{ file.name }}</b><span>{{ file.reason[lang] }}</span>
        </div>
      </div>
    </div>
    <div class="foot">
      <button class="btn primary" type="button" autofocus @click="emit('close')">
        {{ w('gotIt') }}
      </button>
    </div>
  </EditorDialog>
</template>
