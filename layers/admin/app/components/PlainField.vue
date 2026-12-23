<script setup lang="ts">
import type { Text } from '~~/shared/schema/content'
import { words, type Lang } from '../words'

withDefaults(
  defineProps<{
    id: string
    label: string
    value: string | undefined
    type?: 'text' | 'email' | 'tel'
    problem?: Text
    lang: Lang
  }>(),
  { type: 'text', problem: undefined },
)
const emit = defineEmits<{ update: [value: string] }>()
const inputValue = (event: Event) => (event.target as HTMLInputElement).value
</script>

<template>
  <div class="field">
    <label :for="id">{{ label }}</label>
    <input
      :id="id"
      class="input"
      :type="type"
      :value="value ?? ''"
      :aria-invalid="problem ? 'true' : undefined"
      @input="emit('update', inputValue($event))"
      @change="emit('update', inputValue($event).trim())"
    />
    <p v-if="problem" class="note bad">
      <EditorIcon name="alert" /><span>{{ label }}{{ words.colon[lang] }}{{ problem[lang] }}</span>
    </p>
  </div>
</template>
