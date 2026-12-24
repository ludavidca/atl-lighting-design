<script setup lang="ts">
import mark from '../assets/images/atl-mark.png'
import mark2 from '../assets/images/atl-mark@2x.png'
import mark3 from '../assets/images/atl-mark@3x.png'
import { words, type Lang } from '../words'

defineProps<{ lang: Lang }>()
const srcset = `${mark2} 2x, ${mark3} 3x`
</script>

<template>
  <img
    class="mark"
    :src="mark"
    :srcset="srcset"
    :alt="words.brand[lang]"
    width="60"
    height="22"
  /><span>{{ words.editorName[lang] }}</span>
</template>
