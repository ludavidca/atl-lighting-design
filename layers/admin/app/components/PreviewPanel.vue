<script setup lang="ts">
import type { Device, PreviewView } from '../screens'
import { words, type Lang, type WordKey } from '../words'

const props = defineProps<{ lang: Lang; view: PreviewView }>()
const emit = defineEmits<{ language: [lang: Lang]; device: [device: Device]; close: [] }>()

const w = (key: WordKey) => words[key][props.lang]
const LANGS: { id: Lang; label: WordKey }[] = [
  { id: 'cn', label: 'chinese' },
  { id: 'en', label: 'english' },
]
const DEVICES: { id: Device; label: WordKey }[] = [
  { id: 'computer', label: 'computer' },
  { id: 'phone', label: 'phone' },
]
</script>

<template>
  <div class="preview" role="dialog" aria-modal="true" :aria-label="w('preview')">
    <div class="bar">
      <span class="small muted">{{ w('previewNotPublished') }}</span>
      <div class="seg" role="group" :aria-label="w('previewLanguage')">
        <button
          v-for="item in LANGS"
          :key="item.id"
          type="button"
          :aria-pressed="view.lang === item.id"
          @click="emit('language', item.id)"
        >
          {{ w(item.label) }}
        </button>
      </div>
      <div class="seg" role="group" :aria-label="w('previewDevice')">
        <button
          v-for="item in DEVICES"
          :key="item.id"
          type="button"
          :aria-pressed="view.device === item.id"
          @click="emit('device', item.id)"
        >
          <EditorIcon :name="item.id === 'phone' ? 'phone' : 'laptop'" />{{ w(item.label) }}
        </button>
      </div>
      <button class="btn primary" type="button" @click="emit('close')">
        {{ w('backToEditing') }}
      </button>
    </div>
    <div class="canvas" :class="view.device">
      <iframe src="/admin/preview" :title="w('preview')" />
    </div>
  </div>
</template>
