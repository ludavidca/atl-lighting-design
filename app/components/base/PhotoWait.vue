<script setup lang="ts">
import type { Image } from '~~/shared/schema/content'

const props = defineProps<{ image: Image; sizes: string }>()

await readyWithin([preparePhoto(props.image, props.sizes)], READY_CAP)
</script>

<template>
  <span hidden />
</template>
