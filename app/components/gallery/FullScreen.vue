<script setup lang="ts">
import type { Image } from '~~/shared/schema/content'

const props = defineProps<{
  photos: Image[]
  shots: { n: number; photo: Image }[]
  label: (n: number) => string
  closing?: boolean
}>()
const index = defineModel<number>('index', { required: true })
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const closeButton = useTemplateRef<HTMLButtonElement>('closeButton')

const total = computed(() => props.photos.length)
const many = computed(() => total.value > 1)
const step = (by: number) => (index.value = stepIndex(index.value, by, total.value))

const shape = ref<ScreenShape>({ portrait: false, short: false, touch: false })
const sideways = ref<Sideways>('upright')
const view = computed(() => {
  const photo = props.photos[index.value]
  return photo
    ? sidewaysView(sideways.value, shape.value, photo)
    : { offerTurn: false, wide: false, turnLabel: 'gallery.viewSideways' as const }
})

const thumbs = useThumbnails(
  () => (many.value ? dialog.value?.getBoundingClientRect() : undefined),
  FULL_SCREEN_BAND,
)
const swipe = useSwipe(step, () => sideways.value === 'turned')

function measure() {
  shape.value = {
    portrait: window.innerHeight > window.innerWidth,
    short: window.innerHeight <= 500,
    touch: window.matchMedia('(pointer: coarse)').matches,
  }
  sideways.value = sidewaysAfterResize(sideways.value, shape.value)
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
  if (!('requestFullscreen' in document.documentElement) || !('lock' in orientation)) return false
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    await Promise.race([
      orientation.lock('landscape'),
      new Promise((_, refuse) => setTimeout(refuse, 800)),
    ])
    await new Promise((resolve) => setTimeout(resolve, 400))
    return window.innerHeight < window.innerWidth
  } catch {
    return false
  }
}

let busy = false
async function toggleSideways() {
  if (busy) return
  busy = true
  const turning = sideways.value === 'upright'
  const locked = turning && (await lockSideways())
  if (!turning || !locked) {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined)
    unlock()
  }
  sideways.value = sidewaysAfterToggle(sideways.value, locked)
  busy = false
  await nextTick()
  if (!motionOff())
    dialog.value?.querySelector('.shot.current img')?.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 320,
      easing: 'cubic-bezier(.4,0,.2,1)',
    })
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'ArrowLeft') step(-1)
  else if (event.key === 'ArrowRight') step(1)
  else return
  event.preventDefault()
}

const settled = ref(false)

onMounted(() => {
  requestAnimationFrame(() => (settled.value = true))
  measure()
  dialog.value?.showModal()
  closeButton.value?.focus()
  window.addEventListener('resize', measure)
  document.addEventListener('fullscreenchange', leftFullscreen)
})
onBeforeUnmount(() => {
  unlock()
  window.removeEventListener('resize', measure)
  document.removeEventListener('fullscreenchange', leftFullscreen)
})
</script>

<template>
  <dialog
    ref="dialog"
    class="full"
    :aria-label="label(index)"
    :data-settled="settled || undefined"
    :data-turn="sideways === 'turned' || undefined"
    :data-wide="view.wide || undefined"
    :data-near="thumbs.near.value || undefined"
    :data-closing="closing || undefined"
    @cancel.prevent="emit('close')"
    @keydown="onKey"
    @touchstart.passive="swipe.onTouchStart"
    @touchmove="swipe.onTouchMove"
    @touchend.passive="swipe.onTouchEnd"
    @pointermove="thumbs.onPointer"
    @pointerleave="thumbs.onLeave"
  >
    <div class="stage">
      <AppImage
        v-for="{ n, photo } in shots"
        :key="n"
        class="shot"
        :class="{ current: n === index }"
        :image="photo"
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
      <ThumbStrip
        :photos="photos"
        :index="index"
        :label="label"
        :loaded="thumbs.wanted.value"
        sizes="72px"
        @pick="index = $event"
        @want="thumbs.want"
      />
    </template>
    <button v-if="view.offerTurn" class="turn" type="button" @click="toggleSideways">
      {{ t(view.turnLabel) }}
    </button>
  </dialog>
</template>

<style scoped>
.full {
  --t: env(safe-area-inset-top, 0px);
  --r: env(safe-area-inset-right, 0px);
  --b: env(safe-area-inset-bottom, 0px);
  --l: env(safe-area-inset-left, 0px);
  --contain-x: 0.5;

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
  isolation: isolate;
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

.stage:has(.shot:not(.current)) .shot {
  mix-blend-mode: plus-lighter;
}

button {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--ink);
  transition: color 200ms var(--soft);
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
  top: calc(50% - 1.5px);
  left: 0;
  width: 100%;
  height: 3px;
  background: currentColor;
  content: '';
  transform: rotate(45deg);
}

.close i::after {
  transform: rotate(-45deg);
}

.full[data-closing] :is(.close, .arrow, .count, .turn, .thumbs) {
  visibility: hidden;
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

.full .thumbs {
  position: absolute;
  z-index: 2;
  right: 72px;
  bottom: 0;
  left: 72px;
  justify-content: center;
  padding: var(--s6) 0 var(--s3);
  background: linear-gradient(transparent, rgb(0 0 0 / 0.85));
  opacity: 0;
  pointer-events: none;
}

.full .thumbs :deep(button) {
  flex: 0 1 72px;
  min-width: 0;
}

.full[data-near] .thumbs,
.full .thumbs:has(:focus-visible) {
  opacity: 1;
}

.full[data-near] .thumbs :deep(button),
.full .thumbs:has(:focus-visible) :deep(button) {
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
  .close:hover,
  .turn:hover {
    color: var(--hi);
  }
}

@media (hover: none), (max-width: 760px) {
  .full .thumbs {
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
  .shot {
    transition: none;
  }
}
</style>
