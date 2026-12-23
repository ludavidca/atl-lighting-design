<script setup lang="ts">
import { LANGUAGE_TAGS } from '~~/shared/schema/locales'
import type { Version } from '~~/shared/schema/publish'
import { publishedBy } from '../logic/restore'
import { words, type Lang, type WordKey } from '../words'

const props = defineProps<{
  versions: Version[] | 'loading' | 'failed'
  lang: Lang
  opening: boolean
}>()
const emit = defineEmits<{ preview: [version: Version]; restore: [version: Version]; retry: [] }>()

const w = (key: WordKey) => words[key][props.lang]
const SHOWN = 6
const all = ref(false)
const shown = computed(() =>
  Array.isArray(props.versions) ? props.versions.slice(0, all.value ? undefined : SHOWN) : [],
)
const when = (at: string) =>
  new Date(at).toLocaleString(LANGUAGE_TAGS[props.lang], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
const who = (version: Version) => publishedBy(version.message) ?? w('otherUpdate')
</script>

<template>
  <section class="sec">
    <header>
      <h2>{{ w('earlierVersions') }}</h2>
      <p>{{ w('earlierHelp') }}</p>
    </header>
    <p v-if="versions === 'loading'" class="muted" role="status">{{ w('loading') }}</p>
    <div v-else-if="versions === 'failed'" class="hint bad" role="alert">
      <EditorIcon name="alert" /><span>{{ w('versionsFailed') }}</span>
      <button class="btn" type="button" @click="emit('retry')">
        <EditorIcon name="retry" />{{ w('tryAgain') }}
      </button>
    </div>
    <template v-else>
      <div
        v-for="(version, index) in shown"
        :key="version.commit"
        class="row version"
        :class="{ current: index === 0 }"
      >
        <span class="muted"><EditorIcon name="history" /></span>
        <div class="txt">
          <b>{{ when(version.at) }} · {{ who(version) }}</b>
          <span v-if="index === 0" class="now">{{ w('onWebsiteNow') }}</span>
        </div>
        <template v-if="index > 0">
          <button
            class="btn quiet"
            type="button"
            :disabled="opening"
            @click="emit('preview', version)"
          >
            <EditorIcon name="eye" />{{ w('previewThis') }}
          </button>
          <button
            class="btn quiet"
            type="button"
            :disabled="opening"
            @click="emit('restore', version)"
          >
            <EditorIcon name="undo" />{{ w('restoreThis') }}
          </button>
        </template>
      </div>
      <button
        v-if="!all && versions.length > SHOWN"
        class="btn quiet"
        type="button"
        @click="all = true"
      >
        {{ w('showEarlier') }}
      </button>
    </template>
  </section>
</template>
