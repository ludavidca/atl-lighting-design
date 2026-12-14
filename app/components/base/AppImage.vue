<script setup lang="ts">
import type { Image } from '~~/shared/schema/content'
import { editedSize } from '~~/shared/schema/photos'

type Status = 'loading' | 'loaded' | 'failed'

const props = withDefaults(
  defineProps<{
    image: Image
    alt: string
    sizes?: string
    fit?: 'cover' | 'contain'
    fill?: boolean
    priority?: boolean
  }>(),
  { sizes: '100vw', fit: 'cover', fill: false, priority: false },
)

const nuxtApp = useNuxtApp()
const shown = shallowRef(props.image)
const status = ref<Status>('loading')
const box = useTemplateRef<HTMLElement>('box')
const near = useNearby(box)
const placeholder = usePlaceholder(() => shown.value)
const photo = useTemplateRef<HTMLImageElement>('photo')
onMounted(() => {
  const img = photo.value
  if (img?.complete) status.value = img.naturalWidth > 0 ? 'loaded' : 'failed'
})

const sources = computed(() => photoSources(shown.value))
const size = computed(() => editedSize(shown.value))
const position = computed(() =>
  props.fit === 'cover' ? focusPosition(shown.value) : 'var(--contain-at, 50% 50%)',
)
const style = computed(() => ({
  '--at': position.value,
  '--fit': props.fit,
  aspectRatio: props.fill
    ? undefined
    : `${String(size.value.width)} / ${String(size.value.height)}`,
  backgroundImage:
    placeholder.value && status.value !== 'loaded' ? `url("${placeholder.value}")` : undefined,
}))

let swap = 0
watch(
  () => props.image,
  async (next) => {
    const ticket = ++swap
    await preparePhoto(next, props.sizes).catch(() => undefined)
    if (ticket !== swap) return
    shown.value = next
    status.value = 'loaded'
  },
)

if (props.priority) {
  useHead({
    link: [
      {
        rel: 'preload',
        as: 'image',
        type: 'image/avif',
        imagesrcset: sources.value.avif,
        imagesizes: props.sizes,
        fetchpriority: 'high',
      },
    ],
  })
}

const holdPage = props.priority && import.meta.client && !nuxtApp.isHydrating
</script>

<template>
  <span
    ref="box"
    class="app-image"
    :class="[fit, { fill, failed: status === 'failed' }]"
    :style="style"
  >
    <picture>
      <source type="image/avif" :srcset="sources.avif" :sizes="sizes" />
      <img
        ref="photo"
        :srcset="sources.webp"
        :src="sources.fallback"
        :sizes="sizes"
        :alt="alt"
        :width="size.width"
        :height="size.height"
        :loading="priority || near ? 'eager' : 'lazy'"
        :fetchpriority="priority ? 'high' : 'auto'"
        :decoding="priority ? 'sync' : 'async'"
        draggable="false"
        @load="status = 'loaded'"
        @error="status = 'failed'"
      />
    </picture>
    <PhotoWait v-if="holdPage" :image="image" :sizes="sizes" />
  </span>
</template>

<style scoped>
.app-image {
  position: relative;
  display: block;
  overflow: hidden;
  background-color: var(--surface);
  background-position: var(--at);
  background-repeat: no-repeat;
  background-size: var(--fit);
}

.app-image.fill {
  position: absolute;
  inset: 0;
}

.app-image.contain {
  background-color: transparent;
}

img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: var(--fit);
  object-position: var(--at);
  user-select: none;
  -webkit-touch-callout: none;
}

.failed img {
  visibility: hidden;
}
</style>
