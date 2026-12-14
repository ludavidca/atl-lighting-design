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
  <EditorDialog
    :close="close"
    alert
    labelledby="confirm-title"
    describedby="confirm-body"
    @close="emit('cancel')"
  >
    <h2 id="confirm-title">{{ title }}</h2>
    <p id="confirm-body">{{ body }}</p>
    <div class="foot">
      <button v-if="alternative" class="btn quiet left" type="button" @click="emit('alternative')">
        {{ alternative }}
      </button>
      <button class="btn" type="button" autofocus @click="emit('cancel')">{{ cancel }}</button>
      <button class="btn" :class="danger ? 'danger' : 'primary'" type="button" @click="emit('ok')">
        <EditorIcon v-if="danger" name="trash" />{{ ok }}
      </button>
    </div>
  </EditorDialog>
</template>
