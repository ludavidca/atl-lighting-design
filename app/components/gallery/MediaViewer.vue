<script setup lang="ts">
import { inFullScreenEntry, leaveStaleFullScreenEntry } from './fullScreenHistory'
import { nextTick } from 'vue'
import type { Image } from '~~/shared/schema/content'
import { editedSize } from '~~/shared/schema/photo-sizes'
import { keepPlace, keptPlace, takePlace } from '~/composables/places'
import { isLanguageSwitch, pathWithoutLocale } from '~/composables/useSiteNav'

const props = withDefaults(
  defineProps<{
    photos: Image[]
    title: string
    fullScreen?: boolean
    sizes?: string
    priority?: boolean
    strip?: 'overlay' | 'row'
  }>(),
  {
    fullScreen: false,
    strip: 'overlay',
    sizes: '(max-width: 760px) calc(100vw - 40px), 1120px',
    priority: false,
  },
)
const index = defineModel<number>('index', { default: 0 })
const route = useRoute()
const where = pathWithoutLocale(route.path)
const firstPhoto = props.photos[0]?.id ?? ''
if (import.meta.client) {
  const opensOn = takePlace('opensOn', where)
  const at = opensOn ? props.photos.findIndex((photo) => photo.id === opensOn) : -1
  const came = (history.state as { back?: unknown } | null)?.back
  const before =
    typeof came === 'string' && isLanguageSwitch(came, route.path)
      ? keptPlace('photo', firstPhoto)
      : undefined
  if (at >= 0) index.value = at
  else if (before !== undefined && before < props.photos.length) index.value = before
}
watch(
  index,
  (at) => {
    keepPlace('photo', firstPhoto, at)
  },
  { immediate: true },
)

const { t } = useI18n()
const root = useTemplateRef<HTMLElement>('root')
const frame = useTemplateRef<HTMLElement>('frame')

const total = computed(() => props.photos.length)
const many = computed(() => total.value > 1)
const label = (n: number) =>
  t('gallery.photo', { title: props.title, n: n + 1, total: total.value })
const ratio = computed(() => {
  const photo = props.photos[index.value]
  if (!photo) return 1.5
  const { width, height } = editedSize(photo)
  return width / height
})

const kept = ref<number[]>([])
let last: number | undefined
watch(
  [index, total],
  ([now, count]) => {
    kept.value = withNeighbours(last === undefined ? [] : [last], now, count)
    last = now
  },
  { immediate: true },
)
const shots = computed(() =>
  kept.value.flatMap((n) => {
    const photo = props.photos[n]
    return photo ? [{ n, photo }] : []
  }),
)

const step = (by: number) => (index.value = stepIndex(index.value, by, total.value))

const stripOpen = ref(false)
const thumbs = useThumbnails(() => (many.value ? frame.value?.getBoundingClientRect() : undefined))
const { onTouchStart, onTouchEnd } = useSwipe(step)

function toggleStrip() {
  stripOpen.value = !stripOpen.value
  thumbs.want()
}

function onKey(event: KeyboardEvent) {
  if (full.value) return
  if (event.key === 'ArrowLeft') step(-1)
  else if (event.key === 'ArrowRight') step(1)
  else return
  event.preventDefault()
}

const full = ref(false)
const settled = ref(false)
const CENTRE_AFTER = 40
watch(index, () => {
  setTimeout(() => {
    const row = root.value?.querySelector<HTMLElement>('.thumbs')
    const current = row?.querySelector<HTMLElement>('.current')
    if (row && current)
      row.scrollLeft = current.offsetLeft - (row.clientWidth - current.offsetWidth) / 2
  }, CENTRE_AFTER)
})

let entry = false
function onPop() {
  if (!entry || !full.value || inFullScreenEntry()) return
  entry = false
  closeFull()
}
function askClose() {
  if (entry) {
    entry = false
    history.back()
  }
  closeFull()
}
onMounted(() => {
  leaveStaleFullScreenEntry()
  requestAnimationFrame(() => (settled.value = true))
  window.addEventListener('popstate', onPop)
})
onBeforeUnmount(() => {
  window.removeEventListener('popstate', onPop)
})
let opener: HTMLElement | null = null

const shotIn = (scope: string) =>
  root.value?.querySelector<HTMLImageElement>(`${scope} .shot.current img`) ?? null

function carry(
  from: HTMLImageElement | null,
  change: () => void,
  to: () => HTMLImageElement | null,
  kind: 'vt-open' | 'vt-close',
) {
  if (!canCarry(from)) {
    change()
    return
  }
  carryPhoto(
    from,
    async () => {
      change()
      await nextTick()
    },
    to,
    kind,
  )
}

function openFull(event: MouseEvent) {
  const button = event.currentTarget
  opener =
    button instanceof HTMLElement && button.classList.contains('go-full') ? button : frame.value
  carry(
    shotIn('.frame'),
    () => (full.value = true),
    () => shotIn('.full'),
    'vt-open',
  )
  history.pushState({ ...history.state, fullScreen: true }, '')
  entry = true
}

function closeFull() {
  const back = opener?.isConnected ? opener : frame.value
  carry(
    shotIn('.full'),
    () => {
      full.value = false
      void nextTick(() => back?.focus({ preventScroll: true }))
    },
    () => shotIn('.frame'),
    'vt-close',
  )
}
</script>

<template>
  <div
    ref="root"
    class="viewer"
    :data-settled="settled || undefined"
    :data-strip="strip"
    :data-near="thumbs.near.value || undefined"
    :style="{ '--ratio': ratio }"
    @keydown="onKey"
    @pointermove="thumbs.onPointer"
    @pointerleave="thumbs.onLeave"
  >
    <div
      ref="frame"
      class="frame"
      tabindex="0"
      role="group"
      :aria-label="label(index)"
      @touchstart.passive="onTouchStart"
      @touchend.passive="onTouchEnd"
    >
      <AppImage
        v-for="{ n, photo } in shots"
        :key="n"
        class="shot"
        :class="{ current: n === index }"
        :image="photo"
        :alt="n === index ? label(n) : ''"
        :aria-hidden="n === index ? undefined : 'true'"
        :sizes="sizes"
        :priority="priority && n === index"
        fit="contain"
        fill
      />
      <button
        v-if="fullScreen"
        class="open"
        type="button"
        :aria-label="t('gallery.fullScreen')"
        tabindex="-1"
        @click="openFull"
      />
      <template v-else-if="many">
        <button
          class="half before"
          type="button"
          tabindex="-1"
          aria-hidden="true"
          @click="step(-1)"
        />
        <button
          class="half after"
          type="button"
          tabindex="-1"
          aria-hidden="true"
          @click="step(1)"
        />
      </template>
    </div>

    <div v-if="many || fullScreen" class="bar">
      <template v-if="many">
        <button
          class="previous"
          type="button"
          :aria-label="t('gallery.previousPhoto')"
          @click="step(-1)"
        >
          <span aria-hidden="true">{{ t('gallery.previous') }}</span><i aria-hidden="true" />
        </button>
        <span class="count" aria-live="polite">{{
          t('gallery.count', { n: index + 1, total })
        }}</span>
        <button class="next" type="button" :aria-label="t('gallery.nextPhoto')" @click="step(1)">
          <span aria-hidden="true">{{ t('gallery.next') }}</span><i aria-hidden="true" />
        </button>
        <button
          v-if="strip === 'overlay'"
          class="strip"
          type="button"
          :aria-expanded="stripOpen"
          @click="toggleStrip"
        >
          {{ t('gallery.thumbnails') }}
        </button>
      </template>
      <button v-if="fullScreen" class="go-full" type="button" @click="openFull">
        {{ t('gallery.fullScreen') }}
      </button>
    </div>

    <ThumbStrip
      v-if="many"
      :data-open="stripOpen || undefined"
      :photos="photos"
      :index="index"
      :label="label"
      :loaded="strip === 'row' || thumbs.wanted.value"
      sizes="88px"
      :brighten="false"
      @pick="index = $event"
      @want="thumbs.want"
    />

    <FullScreen
      v-if="fullScreen && full"
      v-model:index="index"
      :photos="photos"
      :shots="shots"
      :label="label"
      @close="askClose"
    />
  </div>
</template>

<style scoped>
.viewer {
  --contain-x: 0;
  --row: max(min(100%, calc(100% * var(--ratio) / 1.5)), min(100%, 350px));

  position: relative;
}

.viewer[data-strip='row'] {
  --row: 100%;
}

.frame {
  position: relative;
  aspect-ratio: 3 / 2;
  touch-action: pan-y;
}

.frame:focus-visible::after {
  position: absolute;
  inset: 0;
  z-index: 6;
  border: 3px solid var(--ink);
  box-shadow: inset 0 0 0 2px var(--bg);
  content: '';
  pointer-events: none;
}

.shot {
  opacity: 0;
  transition: opacity var(--change) var(--soft);
}

.shot.current {
  opacity: 1;
}

.open,
.half {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 2;
}

.open {
  left: 0;
  width: 100%;
  cursor: zoom-in;
}

.half.before {
  left: 0;
  width: 35%;
  cursor: w-resize;
}

.half.after {
  right: 0;
  width: 65%;
  cursor: e-resize;
}

.bar {
  display: flex;
  align-items: center;
  gap: var(--s4);
  width: var(--row);
  margin-top: var(--s1);
  color: var(--ink-3);
  font-size: var(--fs-small);
  font-variant-numeric: tabular-nums;
}

.bar button {
  min-width: 44px;
  min-height: 44px;
  color: var(--ink);
  text-align: left;
  white-space: nowrap;
  transition: color 200ms var(--soft);
}

.bar button:hover {
  color: var(--hi);
}

.bar i {
  display: none;
}

.count {
  min-width: 3.5em;
  text-align: center;
}

.bar .strip {
  display: none;
}

.bar .go-full {
  margin-left: auto;
  text-align: right;
}

.viewer[data-strip='overlay'] .thumbs {
  position: absolute;
  z-index: 3;
  left: 0;
  bottom: 48px;
  width: var(--row);
  padding: var(--s6) 0 var(--s2);
  background: linear-gradient(transparent, rgb(0 0 0 / 0.78));
  opacity: 0;
  pointer-events: none;
}

.viewer[data-strip='overlay'] .thumbs :deep(button) {
  flex: 1 1 0;
  min-width: 40px;
  max-width: 88px;
}

.viewer[data-strip='overlay'][data-near] .thumbs,
.viewer[data-strip='overlay'] .thumbs:has(:focus-visible),
.viewer[data-strip='overlay'] .thumbs[data-open] {
  opacity: 1;
}

.viewer[data-strip='overlay'][data-near] .thumbs :deep(button),
.viewer[data-strip='overlay'] .thumbs:has(:focus-visible) :deep(button),
.viewer[data-strip='overlay'] .thumbs[data-open] :deep(button) {
  pointer-events: auto;
}

.viewer[data-strip='row'] .thumbs {
  flex-wrap: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
}

.viewer[data-strip='row'] .thumbs::-webkit-scrollbar {
  display: none;
}

@media (hover: hover) {
  .viewer[data-strip='row'] .thumbs :deep(button:hover:not(.current, :focus-visible)) {
    opacity: 0.8;
  }
}

.viewer[data-strip='row'] .thumbs :deep(button) {
  flex: none;
  width: 88px;
  height: 60px;
  aspect-ratio: auto;
  opacity: 0.4;
}

.viewer[data-strip='row'] .thumbs :deep(button:hover:not(.current, :focus-visible)) {
  opacity: 0.8;
}

.viewer[data-strip='row'] .thumbs :deep(button.current),
.viewer[data-strip='row'] .thumbs :deep(button:focus-visible) {
  opacity: 1;
}

@media (hover: none) {
  .bar .strip {
    display: block;
    margin-left: auto;
  }

  .strip + .go-full {
    margin-left: 0;
  }

  .viewer[data-strip='overlay'] .thumbs:not([data-open]) {
    visibility: hidden;
  }
}

@media (max-width: 760px) and (hover: none) {
  .strip + .go-full {
    margin-left: var(--s3);
  }
}

@media (max-width: 760px) {
  .viewer {
    --row: 100%;
  }

  .viewer[data-strip='overlay'] {
    --contain-x: 0.5;
  }

  .bar {
    gap: 0;
  }

  .bar button span {
    display: none;
  }

  .bar i {
    display: block;
    width: 10px;
    height: 10px;
    margin: 0 auto;
    border-left: 1.5px solid;
    border-bottom: 1.5px solid;
    transform: rotate(45deg);
  }

  .bar .next i {
    transform: rotate(-135deg);
  }

  .previous {
    margin-left: -17px;
  }

  .previous,
  .next {
    text-align: center;
  }

  .viewer[data-strip='overlay'] .thumbs {
    position: static;
    display: none;
    flex-wrap: nowrap;
    overflow-x: auto;
    padding: var(--s2) 0 0;
    background: none;
    opacity: 1;
    pointer-events: auto;
    scrollbar-width: none;
  }

  .viewer[data-strip='overlay'] .thumbs::-webkit-scrollbar {
    display: none;
  }

  .viewer[data-strip='overlay'] .thumbs[data-open] {
    display: flex;
    visibility: visible;
  }

  .viewer[data-strip] .thumbs :deep(button) {
    flex: none;
    width: 72px;
    height: 48px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .shot {
    transition: none;
  }
}
</style>

<style>
@starting-style {
  .viewer[data-settled] .frame .shot.current,
  .full[data-settled] .shot.current {
    opacity: 0;
  }
}

:root:has(dialog.full[open]) {
  overflow: hidden;
}
</style>
