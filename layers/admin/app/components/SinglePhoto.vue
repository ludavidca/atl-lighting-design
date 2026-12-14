<script setup lang="ts">
import type { Image } from '~~/shared/schema/content'
import type { Job } from '../logic/uploads'
import { words, type Lang, type WordKey } from '../words'

const props = defineProps<{
  label: string
  photo: Image | undefined
  url: string | undefined
  job: Job | undefined
  lang: Lang
  removable?: boolean
}>()

const emit = defineEmits<{ add: [files: File[]]; crop: []; remove: []; dismiss: [] }>()
const w = (key: WordKey) => words[key][props.lang]

function chosen(event: Event) {
  const input = event.target as HTMLInputElement
  emit('add', [...(input.files ?? [])])
  input.value = ''
}

const jobText = computed(() => {
  const job = props.job
  if (!job) return ''
  if (job.stage === 'uploading') return `${w('uploading')} ${String(Math.round(job.progress))}%`
  if (job.stage === 'processing') return w('makingSizes')
  if (job.stage === 'interrupted') return w('uploadInterrupted')
  return job.message?.[props.lang] ?? w('uploadFailed')
})
</script>

<template>
  <div class="field">
    <span class="lab">{{ label }}</span>
    <div class="photo-one">
      <div class="frame">
        <img v-if="photo && url" :src="url" alt="" />
        <div v-else-if="job" class="veil" :class="{ bad: job.stage === 'failed' }" role="status">
          <EditorIcon :name="job.stage === 'failed' ? 'alert' : 'upload'" /><span>{{
            jobText
          }}</span>
        </div>
      </div>
      <div class="acts">
        <label class="btn">
          <EditorIcon name="upload" />{{ photo ? w('replacePhoto') : w('uploadPhoto') }}
          <input
            type="file"
            class="sr"
            accept="image/jpeg,image/png,image/webp,image/tiff"
            :aria-label="`${label}${w('colon')}${photo ? w('replacePhoto') : w('uploadPhoto')}`"
            @change="chosen"
          />
        </label>
        <button v-if="photo" class="btn quiet" type="button" @click="emit('crop')">
          <EditorIcon name="crop" />{{ w('crop') }}
        </button>
        <button v-if="photo && removable" class="btn quiet" type="button" @click="emit('remove')">
          <EditorIcon name="trash" />{{ w('removePhoto') }}
        </button>
        <button
          v-if="job && job.stage === 'failed'"
          class="btn del"
          type="button"
          @click="emit('dismiss')"
        >
          {{ w('remove') }}
        </button>
      </div>
    </div>
  </div>
</template>
