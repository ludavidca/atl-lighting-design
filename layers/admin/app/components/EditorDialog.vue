<script setup lang="ts">
import { useModal } from '../services/modal'

defineProps<{
  close: string
  big?: boolean
  alert?: boolean
  labelledby: string
  describedby?: string
}>()
const emit = defineEmits<{ close: [] }>()

useModal(useTemplateRef<HTMLDialogElement>('root'))
</script>

<template>
  <dialog
    ref="root"
    class="scrim"
    :role="alert ? 'alertdialog' : undefined"
    :aria-labelledby="labelledby"
    :aria-describedby="describedby"
    @cancel.prevent="emit('close')"
    @click.self="emit('close')"
  >
    <div class="dialog" :class="{ big }">
      <slot />
      <button class="iconbtn x" type="button" :aria-label="close" @click="emit('close')">
        <EditorIcon name="close" />
      </button>
    </div>
  </dialog>
</template>
