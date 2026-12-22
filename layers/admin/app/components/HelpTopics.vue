<script setup lang="ts">
import { HELP, HELP_FIRST } from '../help'
import type { Lang } from '../words'

defineProps<{ lang: Lang }>()
</script>

<template>
  <div class="vpn">
    <EditorIcon name="lock" /><b>{{ HELP_FIRST[lang] }}</b>
  </div>
  <slot />
  <div class="helpgrid">
    <section v-for="topic in HELP" :key="topic.title.en" class="sec">
      <h3>{{ topic.title[lang] }}</h3>
      <ol>
        <li v-for="step in topic.steps" :key="step.en">{{ step[lang] }}</li>
      </ol>
    </section>
  </div>
</template>
