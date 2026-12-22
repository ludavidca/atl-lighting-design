<script setup lang="ts">
import type { Image } from '~~/shared/schema/content'
import type { Job } from '../logic/uploads'
import { words, type Lang, type WordKey } from '../words'

const props = defineProps<{
  label: string
  photo: Image | undefined
  url: string | undefined
  jobs: Job[]
  retryable: string[]
  lang: Lang
  removable?: boolean
}>()

const emit = defineEmits<{
  add: [files: File[]]
  crop: []
  remove: []
  retry: [key: string]
  dismiss: [key: string]
}>()
const w = (key: WordKey) => words[key][props.lang]

function chosen(event: Event) {
  const input = event.target as HTMLInputElement
  emit('add', [...(input.files ?? [])])
  input.value = ''
}
</script>

<template>
  <div class="field">
    <span class="lab">{{ label }}</span>
    <div class="photo-one">
      <div v-if="photo || !jobs.length" class="frame">
        <img v-if="photo && url" :src="url" alt="" />
      </div>
      <UploadTile
        v-for="job in jobs"
        :key="job.key"
        :job="job"
        :retryable="retryable.includes(job.key)"
        :lang="lang"
        @retry="emit('retry', job.key)"
        @dismiss="emit('dismiss', job.key)"
      />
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
      </div>
    </div>
  </div>
</template>
