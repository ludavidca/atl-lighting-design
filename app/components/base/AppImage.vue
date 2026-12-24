<script setup lang="ts">
import type { Image } from '~~/shared/schema/content'
import { editedSize } from '~~/shared/schema/photo-sizes'

type Status = 'loading' | 'loaded' | 'failed'

const props = withDefaults(
  defineProps<{
    image: Image
    alt: string
    sizes?: string
    fit?: 'cover' | 'contain'
    fill?: boolean
    priority?: boolean
    prefetch?: Image
    prefetchSizes?: string
  }>(),
  {
    sizes: '100vw',
    fit: 'cover',
    fill: false,
    priority: false,
    prefetch: undefined,
    prefetchSizes: '100vw',
  },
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

const sourcesOf = inject(PHOTO_SOURCES, photoSources)
const sources = computed(() => sourcesOf(shown.value))
const size = computed(() => editedSize(shown.value))
const position = computed(() =>
  props.fit === 'cover' ? focusPosition(shown.value) : 'calc(var(--contain-x, 0.5) * 100%) 50%',
)
const style = computed(() => ({
  '--at': position.value,
  '--fit': props.fit,
  '--ratio': size.value.width / size.value.height,
  aspectRatio: props.fill
    ? undefined
    : `${String(size.value.width)} / ${String(size.value.height)}`,
  '--placeholder': placeholder.value ? `url("${placeholder.value}")` : undefined,
}))

let swap = 0
watch(
  () => props.image,
  async (next) => {
    const ticket = ++swap
    const result: Status = await preparePhoto(next, props.sizes, sourcesOf(next)).then(
      () => 'loaded',
      () => 'failed',
    )
    if (ticket !== swap) return
    shown.value = next
    status.value = result
  },
)

let prefetched = false
function prefetchNext() {
  if (!props.prefetch || prefetched) return
  prefetched = true
  preparePhoto(props.prefetch, props.prefetchSizes, sourcesOf(props.prefetch)).catch(
    () => (prefetched = false),
  )
}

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
    @pointerenter="prefetchNext"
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
}

.app-image.fill {
  position: absolute;
  inset: 0;
}

.app-image.contain {
  container-type: size;
  background-color: transparent;
}

img,
.failed::before {
  background-image: var(--placeholder, none);
  background-position: var(--at);
  background-repeat: no-repeat;
  background-size: var(--fit);
}

.failed::before {
  position: absolute;
  inset: 0;
  content: '';
}

.app-image.contain.failed::before {
  inset: auto;
}

.app-image.contain.failed::before,
.app-image.contain img {
  --w: min(100cqw, 100cqh * var(--ratio));
  position: absolute;
  top: calc((100cqh - var(--w) / var(--ratio)) / 2);
  left: calc((100cqw - var(--w)) * var(--contain-x, 0.5));
  width: var(--w);
  height: auto;
  aspect-ratio: var(--ratio);
  background-size: 100% 100%;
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
