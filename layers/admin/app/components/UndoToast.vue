<script setup lang="ts">
import { words, type Lang } from '../words'

defineProps<{ shown: boolean; label: string; lang: Lang }>()
const emit = defineEmits<{ undo: [] }>()
</script>

<template>
  <div role="status">
    <div v-if="shown" class="toast">
      <span>{{ label }}</span>
      <button type="button" @click="emit('undo')">
        <EditorIcon name="undo" />{{ words.undo[lang] }}
      </button>
    </div>
  </div>
</template>
