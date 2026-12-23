<script setup lang="ts">
import { words, type Lang } from '../words'

defineProps<{ lang: Lang }>()
</script>

<template>
  <img
    class="mark"
    src="../assets/images/atl-mark.png"
    :alt="words.brand[lang]"
    width="113"
    height="48"
  /><span>{{ words.editorName[lang] }}</span>
</template>
