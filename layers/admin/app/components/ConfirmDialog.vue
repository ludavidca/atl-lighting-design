<script setup lang="ts">
defineProps<{
  title: string
  body: string
  ok: string
  cancel: string
  alternative?: string
  danger?: boolean
  close: string
}>()
const emit = defineEmits<{ ok: []; cancel: []; alternative: [] }>()
</script>

<template>
  <div class="scrim" @click.self="emit('cancel')">
    <div
      class="dialog"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-body"
    >
      <h2 id="confirm-title">{{ title }}</h2>
      <p id="confirm-body">{{ body }}</p>
      <div class="foot">
        <button
          v-if="alternative"
          class="btn quiet left"
          type="button"
          @click="emit('alternative')"
        >
          {{ alternative }}
        </button>
        <button class="btn" type="button" @click="emit('cancel')">{{ cancel }}</button>
        <button
          class="btn"
          :class="danger ? 'danger' : 'primary'"
          type="button"
          @click="emit('ok')"
        >
          <EditorIcon v-if="danger" name="trash" />{{ ok }}
        </button>
      </div>
      <button class="iconbtn x" type="button" :aria-label="close" @click="emit('cancel')">
        <EditorIcon name="close" />
      </button>
    </div>
  </div>
</template>
