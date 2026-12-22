<script setup lang="ts">
import { isPending, type Job } from '../logic/uploads'
import { words, type Lang, type WordKey } from '../words'

const props = defineProps<{ job: Job; retryable: boolean; lang: Lang }>()
const emit = defineEmits<{ retry: []; dismiss: [] }>()

const w = (key: WordKey) => words[key][props.lang]
const stopped = computed(() => !isPending(props.job))
const stageText = computed(() => {
  const { stage, progress, message } = props.job
  if (stage === 'uploading') return `${w('uploading')} ${String(Math.round(progress))}%`
  if (stage === 'processing') return w('makingSizes')
  if (stage === 'interrupted') return w('uploadInterrupted')
  return message?.[props.lang] ?? w('uploadFailed')
})
</script>

<template>
  <div class="tile" :data-job="job.key">
    <div class="shot">
      <div class="veil" :class="{ bad: stopped }" role="status">
        <EditorIcon :name="stopped ? 'alert' : 'upload'" />
        <span>{{ stageText }}</span>
      </div>
      <div v-if="job.stage === 'uploading'" class="prog">
        <i :style="{ width: `${String(job.progress)}%` }" />
      </div>
    </div>
    <div class="acts">
      <span v-if="!stopped" class="small muted">{{ job.name }}</span>
      <template v-else>
        <button v-if="retryable" class="btn quiet" type="button" @click="emit('retry')">
          <EditorIcon name="retry" />{{ w('retry') }}
        </button>
        <span v-else class="small muted">{{ job.name }}</span>
        <button class="btn del" type="button" @click="emit('dismiss')">
          {{ w('remove') }}
        </button>
      </template>
    </div>
  </div>
</template>
