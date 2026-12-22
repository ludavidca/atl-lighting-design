<script setup lang="ts">
import type { SOURCES } from '~~/shared/schema/content'
import { words, type Lang, type WordKey } from '../words'

type Source = (typeof SOURCES)[number]

defineProps<{ source: Source[] | undefined; lang: Lang }>()

const NAMES = {
  'en-site': 'sourceEnglish',
  'cn-site': 'sourceChinese',
  drive: 'sourceDrive',
} as const satisfies Record<Source, WordKey>
</script>

<template>
  <p v-if="source?.length" class="small muted">
    {{ words.source[lang] }}{{ words.colon[lang]
    }}{{ source.map((item) => words[NAMES[item]][lang]).join(words.listJoin[lang]) }}
  </p>
</template>
