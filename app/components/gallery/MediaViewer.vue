<script setup lang="ts">
import { nextTick } from 'vue'
import type { Image } from '~~/shared/schema/content'
import { editedSize } from '~~/shared/schema/photos'

const props = withDefaults(
  defineProps<{
    photos: Image[]
    title: string
    fullScreen?: boolean
    sizes?: string
    priority?: boolean
  }>(),
  {
    fullScreen: false,
    sizes: '(max-width: 760px) calc(100vw - 40px), 1120px',
    priority: false,
  },
)
const index = defineModel<number>('index', { default: 0 })

const { t } = useI18n()
const root = useTemplateRef<HTMLElement>('root')
const frame = useTemplateRef<HTMLElement>('frame')

const total = computed(() => props.photos.length)
const many = computed(() => total.value > 1)
const current = computed(() => props.photos[index.value] ?? props.photos[0]!)
const label = (n: number) =>
  t('gallery.photo', { title: props.title, n: n + 1, total: total.value })
const ratio = computed(() => {
  const { width, height } = editedSize(current.value)
  return width / height
})

const kept = ref(new Set<number>())
watch(
  [index, total],
  () => {
    for (const step of [0, -1, 1]) kept.value.add(stepIndex(index.value, step, total.value))
  },
  { immediate: true },
)
const shots = computed(() => [...kept.value].sort((a, b) => a - b))

const step = (by: number) => (index.value = stepIndex(index.value, by, total.value))
const go = (n: number) => (index.value = n)

const near = ref(false)
const stripOpen = ref(false)
const thumbsWanted = ref(false)
let leaving: ReturnType<typeof setTimeout> | undefined

function setNear(on: boolean) {
  clearTimeout(leaving)
  if (on) {
    near.value = true
    thumbsWanted.value = true
  } else if (near.value) {
    leaving = setTimeout(() => (near.value = false), 300)
  }
}

function onPointer(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || !frame.value || !many.value) return
  const inRow = event.target instanceof Element && !!event.target.closest('.thumbs')
  setNear(
    inRow ||
      nearBottom({ x: event.clientX, y: event.clientY }, frame.value.getBoundingClientRect()),
  )
}

function toggleStrip() {
  stripOpen.value = !stripOpen.value
  thumbsWanted.value = true
}

function onKey(event: KeyboardEvent) {
  if (full.value) return
  if (event.key === 'ArrowLeft') step(-1)
  else if (event.key === 'ArrowRight') step(1)
  else return
  event.preventDefault()
}

let touch: { x: number; y: number } | undefined
function onTouchStart(event: TouchEvent) {
  const point = event.touches[0]
  touch = event.touches.length === 1 && point ? { x: point.clientX, y: point.clientY } : undefined
}
function onTouchEnd(event: TouchEvent) {
  const point = event.changedTouches[0]
  if (!touch || !point) return
  const by = swipeStep({ x: point.clientX - touch.x, y: point.clientY - touch.y })
  touch = undefined
  if (by) step(by)
}

const full = ref(false)
let opener: HTMLElement | null = null

const shotIn = (scope: string) =>
  root.value?.querySelector<HTMLElement>(`${scope} .shot.current img`) ?? null

function carry(from: HTMLElement | null, change: () => void, to: () => HTMLElement | null) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!from || still || !document.startViewTransition) {
    change()
    return
  }
  from.style.viewTransitionName = 'viewer-photo'
  const transition = document.startViewTransition(async () => {
    from.style.viewTransitionName = ''
    change()
    await nextTick()
    const target = to()
    if (target) target.style.viewTransitionName = 'viewer-photo'
  })
  const clear = () => {
    const target = to()
    if (target) target.style.viewTransitionName = ''
  }
  transition.finished.then(clear, clear)
}

function openFull(event: MouseEvent) {
  const button = event.currentTarget
  opener =
    button instanceof HTMLElement && button.classList.contains('go-full') ? button : frame.value
  carry(
    shotIn('.frame'),
    () => (full.value = true),
    () => shotIn('.full'),
  )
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
  )
}
</script>

<template>
  <div
    ref="root"
    class="viewer"
    :data-near="near || undefined"
    :style="{ '--ratio': ratio }"
    @keydown="onKey"
    @pointermove="onPointer"
    @pointerleave="setNear(false)"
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
        v-for="n in shots"
        :key="n"
        class="shot"
        :class="{ current: n === index }"
        :image="photos[n]!"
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
        <button class="strip" type="button" :aria-expanded="stripOpen" @click="toggleStrip">
          {{ t('gallery.thumbnails') }}
        </button>
      </template>
      <button v-if="fullScreen" class="go-full" type="button" @click="openFull">
        {{ t('gallery.fullScreen') }}
      </button>
    </div>

    <div
      v-if="many"
      class="thumbs"
      :data-open="stripOpen || undefined"
      role="group"
      :aria-label="t('gallery.thumbnails')"
      @focusin="thumbsWanted = true"
    >
      <button
        v-for="(photo, n) in photos"
        :key="n"
        type="button"
        :class="{ current: n === index }"
        :aria-label="label(n)"
        :aria-current="n === index || undefined"
        @click="go(n)"
      >
        <AppImage v-if="thumbsWanted" :image="photo" alt="" sizes="88px" fill />
      </button>
    </div>

    <FullScreen
      v-if="fullScreen && full"
      v-model:index="index"
      :photos="photos"
      :shots="shots"
      :label="label"
      @close="closeFull"
    />
  </div>
</template>

<style scoped>
.viewer {
  --contain-at: 0% 50%;
  --row: max(min(100%, calc(100% * var(--ratio) / 1.5)), min(100%, 350px));

  position: relative;
}

.frame {
  position: relative;
  aspect-ratio: 3 / 2;
  touch-action: pan-y;
  outline-offset: 4px;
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
  display: inline-flex;
  align-items: center;
  min-width: 44px;
  min-height: 44px;
  color: var(--ink);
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

.go-full {
  justify-content: flex-end;
  margin-left: auto;
}

.thumbs {
  position: absolute;
  z-index: 3;
  left: 0;
  bottom: 48px;
  display: flex;
  flex-wrap: wrap;
  gap: var(--s2);
  width: var(--row);
  padding: var(--s6) 0 var(--s2);
  background: linear-gradient(transparent, rgb(0 0 0 / 0.78));
  opacity: 0;
  pointer-events: none;
  transition: opacity 240ms var(--soft);
}

.thumbs button {
  position: relative;
  flex: 1 1 0;
  min-width: 40px;
  max-width: 88px;
  aspect-ratio: 3 / 2;
  opacity: 0.6;
  transition: opacity var(--quick) var(--soft);
}

.thumbs button:hover {
  opacity: 0.85;
}

.thumbs button.current,
.thumbs button:focus-visible {
  opacity: 1;
}

.viewer[data-near] .thumbs,
.thumbs:has(:focus-visible),
.thumbs[data-open] {
  opacity: 1;
}

.viewer[data-near] .thumbs button,
.thumbs:has(:focus-visible) button,
.thumbs[data-open] button {
  pointer-events: auto;
}

@media (hover: none) {
  .bar .strip {
    display: inline-flex;
    margin-left: auto;
  }

  .strip + .go-full {
    margin-left: var(--s3);
  }

  .thumbs:not([data-open]) {
    visibility: hidden;
  }
}

@media (max-width: 760px) {
  .viewer {
    --contain-at: 50% 50%;
    --row: 100%;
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
    justify-content: center;
  }

  .bar .strip {
    display: inline-flex;
    margin-left: auto;
  }

  .thumbs {
    position: static;
    display: none;
    padding: var(--s2) 0 0;
    background: none;
    opacity: 1;
    pointer-events: auto;
  }

  .thumbs[data-open] {
    display: flex;
    visibility: visible;
  }

  .thumbs button {
    flex: none;
    width: 72px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .shot,
  .thumbs,
  .thumbs button {
    transition: none;
  }
}
</style>

<style>
::view-transition-group(viewer-photo) {
  animation-duration: var(--travel);
  animation-timing-function: var(--out);
}

::view-transition-old(viewer-photo),
::view-transition-new(viewer-photo) {
  height: 100%;
  object-fit: contain;
}

:root:has(dialog.full[open]) {
  overflow: hidden;
}
</style>
