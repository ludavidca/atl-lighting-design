<script setup lang="ts">
import type { Image } from '~~/shared/schema/content'

withDefaults(
  defineProps<{
    photos: Image[]
    index: number
    label: (n: number) => string
    sizes: string
    loaded: boolean
    brighten?: boolean
  }>(),
  { brighten: true },
)
const emit = defineEmits<{ pick: [n: number]; want: [] }>()

const { t } = useI18n()
</script>

<template>
  <div
    class="thumbs"
    :class="{ brighten }"
    role="group"
    :aria-label="t('gallery.thumbnails')"
    @focusin="emit('want')"
  >
    <button
      v-for="(photo, n) in photos"
      :key="n"
      type="button"
      :class="{ current: n === index }"
      :aria-label="label(n)"
      :aria-current="n === index || undefined"
      @click="emit('pick', n)"
    >
      <AppImage v-if="loaded" :image="photo" alt="" :sizes="sizes" fill />
    </button>
  </div>
</template>

<style scoped>
.thumbs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s2);
  transition: opacity 240ms var(--soft);
}

button {
  position: relative;
  aspect-ratio: 3 / 2;
  opacity: 0.6;
  transition: opacity var(--change) var(--soft);
}

button:hover {
  opacity: 0.8;
  transition-duration: var(--quick);
}

.brighten button {
  transition-duration: var(--quick);
}

.brighten button:hover {
  opacity: 0.85;
}

button.current,
button:focus-visible {
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .thumbs,
  button {
    transition: none;
  }
}
</style>
