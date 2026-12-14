<script setup lang="ts">
import type { Image } from '~~/shared/schema/content'
import { editedSize } from '~~/shared/schema/photos'

type Sideways = 'upright' | 'turned' | 'locked'

const props = defineProps<{
  photos: Image[]
  shots: number[]
  label: (n: number) => string
}>()
const index = defineModel<number>('index', { required: true })
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const closeButton = useTemplateRef<HTMLButtonElement>('closeButton')

const total = computed(() => props.photos.length)
const many = computed(() => total.value > 1)
const step = (by: number) => (index.value = stepIndex(index.value, by, total.value))

const screenShape = reactive({ portrait: false, short: false, coarse: false })
const sideways = ref<Sideways>('upright')
const near = ref(false)
const thumbsWanted = ref(false)

const landscapePhoto = computed(() => {
  const photo = props.photos[index.value]
  if (!photo) return false
  const { width, height } = editedSize(photo)
  return width > height
})
const offerTurn = computed(
  () =>
    sideways.value !== 'upright' ||
    (screenShape.coarse && screenShape.portrait && landscapePhoto.value),
)
const wide = computed(
  () => sideways.value === 'turned' || (!screenShape.portrait && screenShape.short),
)

function measure() {
  screenShape.portrait = window.innerHeight > window.innerWidth
  screenShape.short = window.innerHeight <= 500
  screenShape.coarse = window.matchMedia('(pointer: coarse)').matches
  if (!screenShape.portrait && sideways.value === 'turned') sideways.value = 'upright'
}

function unlock() {
  if (sideways.value !== 'locked') return
  screen.orientation.unlock()
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
}

function leftFullscreen() {
  if (!document.fullscreenElement && sideways.value === 'locked') sideways.value = 'upright'
}

async function lockSideways(): Promise<boolean> {
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (to: 'landscape') => Promise<void>
  }
  if (!document.documentElement.requestFullscreen || !orientation.lock) return false
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    await Promise.race([
      orientation.lock('landscape'),
      new Promise((_, refuse) => setTimeout(refuse, 800)),
    ])
    await new Promise((resolve) => setTimeout(resolve, 400))
    if (window.innerHeight > window.innerWidth) throw new Error('not turned')
    return true
  } catch {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined)
    return false
  }
}

let busy = false
async function toggleSideways() {
  if (busy) return
  busy = true
  if (sideways.value === 'upright') {
    sideways.value = (await lockSideways()) ? 'locked' : 'turned'
  } else {
    unlock()
    sideways.value = 'upright'
  }
  busy = false
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'ArrowLeft') step(-1)
  else if (event.key === 'ArrowRight') step(1)
  else return
  event.preventDefault()
}

const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.02
let touch: { x: number; y: number } | undefined
function onTouchStart(event: TouchEvent) {
  const point = event.touches[0]
  touch = event.touches.length === 1 && point ? { x: point.clientX, y: point.clientY } : undefined
}
function onTouchMove(event: TouchEvent) {
  if (event.touches.length > 1) touch = undefined
  else if (event.cancelable && !zoomed()) event.preventDefault()
}
function onTouchEnd(event: TouchEvent) {
  const point = event.changedTouches[0]
  const start = touch
  touch = undefined
  if (!start || !point || zoomed()) return
  const moved = { x: point.clientX - start.x, y: point.clientY - start.y }
  const by = swipeStep(moved, sideways.value === 'turned')
  if (by) step(by)
}

let leaving: ReturnType<typeof setTimeout> | undefined
function onPointer(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || !many.value) return
  const inRow = event.target instanceof Element && !!event.target.closest('.thumbs')
  clearTimeout(leaving)
  if (inRow || event.clientY >= window.innerHeight - 120) {
    near.value = true
    thumbsWanted.value = true
  } else if (near.value) {
    leaving = setTimeout(() => (near.value = false), 300)
  }
}

onMounted(() => {
  measure()
  dialog.value?.showModal()
  closeButton.value?.focus()
  window.addEventListener('resize', measure)
  document.addEventListener('fullscreenchange', leftFullscreen)
})
onBeforeUnmount(() => {
  unlock()
  clearTimeout(leaving)
  window.removeEventListener('resize', measure)
  document.removeEventListener('fullscreenchange', leftFullscreen)
})
</script>

<template>
  <dialog
    ref="dialog"
    class="full"
    :aria-label="label(index)"
    :data-turn="sideways === 'turned' || undefined"
    :data-wide="wide || undefined"
    :data-near="near || undefined"
    @cancel.prevent="emit('close')"
    @keydown="onKey"
    @touchstart.passive="onTouchStart"
    @touchmove="onTouchMove"
    @touchend.passive="onTouchEnd"
    @pointermove="onPointer"
  >
    <div class="stage">
      <AppImage
        v-for="n in shots"
        :key="n"
        class="shot"
        :class="{ current: n === index }"
        :image="photos[n]!"
        :alt="n === index ? label(n) : ''"
        :aria-hidden="n === index ? undefined : 'true'"
        sizes="100vw"
        fit="contain"
        fill
      />
    </div>
    <button
      ref="closeButton"
      class="close"
      type="button"
      :aria-label="t('gallery.close')"
      @click="emit('close')"
    >
      <i aria-hidden="true" />
    </button>
    <template v-if="many">
      <button
        class="arrow previous"
        type="button"
        :aria-label="t('gallery.previousPhoto')"
        @click="step(-1)"
      >
        <i aria-hidden="true" />
      </button>
      <button
        class="arrow next"
        type="button"
        :aria-label="t('gallery.nextPhoto')"
        @click="step(1)"
      >
        <i aria-hidden="true" />
      </button>
      <span class="count" aria-live="polite">{{
        t('gallery.count', { n: index + 1, total })
      }}</span>
      <div
        class="thumbs"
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
          @click="index = n"
        >
          <AppImage v-if="thumbsWanted" :image="photo" alt="" sizes="72px" fill />
        </button>
      </div>
    </template>
    <button v-if="offerTurn" class="turn" type="button" @click="toggleSideways">
      {{ sideways === 'upright' ? t('gallery.viewSideways') : t('gallery.viewUpright') }}
    </button>
  </dialog>
</template>

<style scoped>
.full {
  --t: env(safe-area-inset-top, 0px);
  --r: env(safe-area-inset-right, 0px);
  --b: env(safe-area-inset-bottom, 0px);
  --l: env(safe-area-inset-left, 0px);
  --contain-at: 50% 50%;

  position: fixed;
  inset: 0;
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr) 72px;
  grid-template-rows: 64px minmax(0, 1fr) 56px;
  align-items: center;
  justify-items: center;
  width: 100%;
  max-width: none;
  height: 100%;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: #000;
  color: var(--ink);
  isolation: isolate;
  overscroll-behavior: contain;
  user-select: none;
}

.full::backdrop {
  background: #000;
}

.stage {
  position: relative;
  grid-column: 2;
  grid-row: 2;
  width: 100%;
  height: 100%;
}

.shot {
  opacity: 0;
  transition: opacity var(--change) var(--soft);
}

.shot.current {
  opacity: 1;
}

button {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--ink);
}

.close {
  grid-column: 3;
  grid-row: 1;
  width: 44px;
  height: 44px;
}

.close i {
  position: relative;
  width: 18px;
  height: 18px;
}

.close i::before,
.close i::after {
  position: absolute;
  top: 50%;
  left: 0;
  width: 100%;
  height: 2px;
  background: currentColor;
  content: '';
  transform: rotate(45deg);
}

.close i::after {
  transform: rotate(-45deg);
}

.arrow {
  grid-row: 2;
  width: 64px;
  height: 120px;
}

.arrow.previous {
  grid-column: 1;
}

.arrow.next {
  grid-column: 3;
}

.arrow i {
  display: block;
  width: 12px;
  height: 12px;
  border-left: 1.5px solid;
  border-bottom: 1.5px solid;
  transform: rotate(45deg);
}

.arrow.next i {
  transform: rotate(-135deg);
}

.count {
  grid-column: 2;
  grid-row: 3;
  color: var(--ink-3);
  font-size: var(--fs-small);
  font-variant-numeric: tabular-nums;
}

.thumbs {
  position: absolute;
  z-index: 2;
  right: 72px;
  bottom: 0;
  left: 72px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--s2);
  padding: var(--s6) 0 var(--s3);
  background: linear-gradient(transparent, rgb(0 0 0 / 0.85));
  opacity: 0;
  pointer-events: none;
  transition: opacity 240ms var(--soft);
}

.thumbs button {
  position: relative;
  flex: 0 1 72px;
  min-width: 0;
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

.full[data-near] .thumbs,
.thumbs:has(:focus-visible) {
  opacity: 1;
}

.full[data-near] .thumbs button,
.thumbs:has(:focus-visible) button {
  pointer-events: auto;
}

.full[data-near] .count,
.full:has(.thumbs :focus-visible) .count {
  visibility: hidden;
}

.turn {
  grid-column: 1 / -1;
  grid-row: 1;
  justify-self: start;
  min-height: 44px;
  margin-left: var(--l);
  padding: 0 var(--s3);
  color: var(--ink-3);
  font-size: var(--fs-small);
  white-space: nowrap;
}

@media (hover: hover) {
  button:hover,
  .turn:hover {
    color: var(--hi);
  }
}

@media (hover: none), (max-width: 760px) {
  .thumbs {
    display: none;
  }
}

@media (max-width: 760px) {
  .full {
    grid-template-columns: 56px minmax(0, 1fr) 56px;
    grid-template-rows: 56px minmax(0, 1fr) 72px;
  }

  .stage {
    grid-column: 1 / -1;
  }

  .arrow {
    grid-row: 3;
    height: 56px;
  }
}

.full[data-turn] {
  --t: env(safe-area-inset-right, 0px);
  --r: env(safe-area-inset-bottom, 0px);
  --b: env(safe-area-inset-left, 0px);
  --l: env(safe-area-inset-top, 0px);

  inset: auto;
  top: 0;
  left: 100dvw;
  width: 100dvh;
  height: 100dvw;
  transform: rotate(90deg);
  transform-origin: 0 0;
}

.full[data-wide] {
  display: block;
}

.full[data-wide] .stage {
  position: absolute;
  top: var(--t);
  left: var(--l);
  width: calc(100% - var(--l) - var(--r));
  height: calc(100% - var(--t) - var(--b));
}

.full[data-wide] :is(.close, .arrow, .count, .turn) {
  position: absolute;
  z-index: 1;
  margin: 0;
  text-shadow:
    0 1px 3px #000,
    0 0 10px #000;
}

.full[data-wide] .close {
  top: calc(var(--t) + 4px);
  right: calc(var(--r) + 4px);
}

.full[data-wide] .arrow {
  top: 50%;
  width: 56px;
  height: 120px;
  filter: drop-shadow(0 0 3px #000);
  transform: translateY(-50%);
}

.full[data-wide] .previous {
  left: var(--l);
}

.full[data-wide] .next {
  right: var(--r);
}

.full[data-wide] .count {
  bottom: calc(var(--b) + 10px);
  left: calc(var(--l) + 16px);
}

.full[data-wide] .turn {
  right: var(--r);
  bottom: var(--b);
}

@media (prefers-reduced-motion: reduce) {
  .shot,
  .thumbs,
  .thumbs button {
    transition: none;
  }
}
</style>
