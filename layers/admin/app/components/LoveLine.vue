<script setup lang="ts">
import { words, type Lang } from '../words'

defineProps<{ lang: Lang }>()
</script>

<template>
  <p class="love">
    {{ words.love[lang] }} <span aria-hidden="true">{{ words.heart[lang] }}</span>
  </p>
</template>
