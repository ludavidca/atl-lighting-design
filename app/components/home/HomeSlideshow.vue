<script setup lang="ts">
import type { Image } from '~~/shared/schema/content'
import { keepPlace, keptPlace } from '~/composables/places'

export interface Slide {
  image: Image
  link?: { to: string; title: string; place: string }
}

const props = defineProps<{ slides: Slide[]; aboutId: string }>()

const ADVANCE = 6000
const HOLD = 9000

const { t } = useI18n()
const nuxtApp = useNuxtApp()
const index = ref(keptPlace('slide', '/') ?? 0)
const paused = ref(keptPlace('paused', '/') ?? false)
watch(index, (at) => {
  keepPlace('slide', '/', at)
})
watch(paused, (now) => {
  keepPlace('paused', '/', now)
})
const pace = ref<'auto' | 'asked'>('auto')
const motion = ref<'full' | 'still'>('full')
const stage = useTemplateRef<HTMLElement>('stage')
let holdUntil = 0
const arriving = ref(import.meta.server || nuxtApp.isHydrating)
const ARRIVE = 1280
const ARRIVE_CAP = 2000
const AFTER_PAGE = 40

const total = computed(() => props.slides.length)
const many = computed(() => total.value > 1)
if (index.value >= total.value) index.value = 0
const current = computed(() => props.slides[index.value] ?? props.slides[0])

const kept = ref(new Set<number>([0, index.value]))
watch(index, (at) => {
  for (const step of [0, 1]) kept.value.add(stepIndex(at, step, total.value))
})
const shown = computed(() =>
  props.slides.map((slide, n) => ({ slide, n })).filter(({ n }) => kept.value.has(n)),
)

let timer: ReturnType<typeof setInterval> | undefined
let still: MediaQueryList | undefined

function waiting() {
  return (
    document.hidden ||
    paused.value ||
    Date.now() < holdUntil ||
    !!stage.value?.matches(':focus-visible, :has(:focus-visible)')
  )
}

function restart() {
  clearInterval(timer)
  timer = undefined
  motion.value = still?.matches ? 'still' : 'full'
  if (!many.value || motion.value === 'still') return
  timer = setInterval(() => {
    if (waiting()) return
    pace.value = 'auto'
    index.value = stepIndex(index.value, 1, total.value)
  }, ADVANCE)
}

function hold() {
  holdUntil = Date.now() + HOLD
}

async function step(by: number) {
  hold()
  pace.value = 'asked'
  const to = stepIndex(index.value, by, total.value)
  if (!kept.value.has(to)) {
    kept.value.add(to)
    await nextTick()
    stage.value?.querySelectorAll('.slide').forEach((slide) => getComputedStyle(slide).opacity)
  }
  index.value = to
}

function togglePause() {
  paused.value = !paused.value
}

async function lightUp() {
  const first = stage.value?.querySelector<HTMLElement>('.slide')
  const img = first?.querySelector('img')
  if (img) await Promise.race([img.decode().catch(() => {}), wait(ARRIVE_CAP)])
  await wait(AFTER_PAGE)
  arriving.value = false
  if (!first || still?.matches) return
  first.animate(
    [
      { opacity: 0, filter: 'brightness(.15) contrast(1.3)' },
      { opacity: 1, offset: 0.45 },
      { opacity: 1, filter: 'brightness(1) contrast(1)' },
    ],
    { duration: ARRIVE, easing: 'cubic-bezier(.2,.7,.2,1)' },
  )
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

onMounted(() => {
  still = window.matchMedia('(prefers-reduced-motion: reduce)')
  still.addEventListener('change', restart)
  kept.value.add(stepIndex(index.value, 1, total.value))
  restart()
  if (arriving.value) void lightUp()
})
onBeforeUnmount(() => {
  clearInterval(timer)
  still?.removeEventListener('change', restart)
})

function onKey(event: KeyboardEvent) {
  if (event.key === 'ArrowLeft') void step(-1)
  else if (event.key === 'ArrowRight') void step(1)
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
  if (by) void step(by)
}

function toAbout(event: MouseEvent) {
  const target = document.getElementById(props.aboutId)
  if (!target) return
  event.preventDefault()
  target.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  })
}
</script>

<template>
  <section
    ref="stage"
    class="slideshow"
    :class="[pace, { arriving }]"
    tabindex="0"
    :aria-roledescription="t('home.carousel')"
    :aria-label="t('home.slideshow')"
    @keydown="onKey"
    @touchstart.passive="onTouchStart"
    @touchend.passive="onTouchEnd"
  >
    <AppImage
      v-for="{ slide, n } in shown"
      :key="n"
      class="slide"
      :class="{ current: n === index }"
      :image="slide.image"
      :alt="n === index ? (slide.link?.title ?? '') : ''"
      :aria-hidden="n === index ? undefined : 'true'"
      :priority="n === 0"
      sizes="max(100vw, 160vh)"
      fill
    />
    <div class="shade" />
    <Transition name="caption" appear>
      <NuxtLink
        v-if="current?.link"
        :key="index"
        class="caption"
        :to="current.link.to"
        @mouseenter="hold"
        @focus="hold"
      >
        <span class="title">{{ current.link.title }}</span>
        <span class="place kicker">{{ current.link.place }}</span>
      </NuxtLink>
    </Transition>
    <div class="controls">
      <div v-if="many" class="steps">
        <button
          class="arrow previous"
          type="button"
          :aria-label="t('home.previous')"
          @click="step(-1)"
        >
          <i aria-hidden="true" />
        </button>
        <button
          v-if="motion === 'full'"
          class="pause"
          type="button"
          :aria-label="paused ? t('home.play') : t('home.pause')"
          @click="togglePause"
        >
          <i :class="paused ? 'play' : 'bars'" aria-hidden="true" />
        </button>
        <button class="arrow next" type="button" :aria-label="t('home.next')" @click="step(1)">
          <i aria-hidden="true" />
        </button>
      </div>
      <a class="down" :href="`#${aboutId}`" @click="toAbout">{{ t('home.about') }}</a>
    </div>
  </section>
</template>

<style scoped>
.slideshow {
  position: relative;
  height: 100vh;
  height: 100svh;
  min-height: 520px;
  overflow: hidden;
  background: var(--bg);
  touch-action: pan-y;
}

.slideshow:focus-visible::after {
  position: absolute;
  inset: 0;
  z-index: 6;
  border: 3px solid var(--ink);
  box-shadow: inset 0 0 0 2px var(--bg);
  content: '';
  pointer-events: none;
}

.slide {
  opacity: 0;
  transition: opacity var(--travel) var(--soft);
}

.asked .slide {
  transition-duration: var(--change);
}

.slide.current {
  opacity: 1;
}

.js .arriving .slide:first-child {
  opacity: 0;
  animation: lift 0s 3s forwards;
}

@media (prefers-reduced-motion: reduce) {
  .js .arriving .slide:first-child {
    animation: lift 0s 3s forwards !important;
  }
}

.shade {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 46%;
  background: linear-gradient(rgb(8 8 10 / 0), rgb(8 8 10 / 0.84));
  pointer-events: none;
}

.caption {
  position: absolute;
  bottom: clamp(24px, 5vh, 48px);
  left: var(--pad);
  max-width: min(620px, calc(100% - 2 * var(--pad)));
  text-shadow: 0 1px 12px rgb(0 0 0 / 0.8);
}

.caption-enter-active {
  transition: opacity var(--change) linear var(--quick);
}

.caption-leave-active {
  pointer-events: none;
  transition: opacity var(--quick) linear;
}

.caption-enter-from,
.caption-leave-to {
  opacity: 0;
}

.caption:hover .title {
  color: var(--hi);
}

.caption .title {
  display: block;
  transition: color 200ms var(--soft);
  font-family: var(--f-display);
  font-size: var(--fs-head);
  line-height: 1.15;
}

.caption .place {
  display: block;
  margin-top: 12px;
  color: var(--ink-2);
}

.controls {
  position: absolute;
  right: var(--pad);
  bottom: clamp(24px, 5vh, 48px);
  z-index: 2;
  display: flex;
  align-items: center;
  gap: var(--s3);
  color: var(--ink-2);
}

.steps {
  display: flex;
  align-items: center;
}

.steps button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  color: var(--ink);
  transition: color 200ms var(--soft);
}

.arrow i {
  display: block;
  box-sizing: border-box;
  width: 10px;
  height: 10px;
  filter: drop-shadow(0 0 4px rgb(0 0 0 / 0.8));
}

.previous i {
  border-bottom: 1.5px solid;
  border-left: 1.5px solid;
  transform: translateX(2px) rotate(45deg);
}

.next i {
  border-top: 1.5px solid;
  border-right: 1.5px solid;
  transform: translateX(-2px) rotate(45deg);
}

.steps .pause {
  color: var(--ink-2);
}

@media (hover: hover) {
  .steps button:hover {
    color: var(--hi);
  }
}

.pause i {
  box-sizing: border-box;
}

.bars {
  width: 8px;
  height: 13px;
  border-right: 1.5px solid;
  border-left: 1.5px solid;
}

.play {
  width: 0;
  height: 0;
  border-top: 7px solid transparent;
  border-bottom: 7px solid transparent;
  border-left: 11px solid;
}

.down {
  display: flex;
  align-items: center;
  min-height: 44px;
  font-size: var(--fs-small);
}

.down::after {
  content: '\a0↓' / '';
}

:lang(zh) .caption .title {
  font-weight: 500;
  text-wrap: balance;
}

@media (max-width: 760px) {
  .caption {
    bottom: 66px;
  }

  .caption .title {
    font-size: var(--fs-name);
  }

  .controls {
    bottom: 12px;
    left: var(--pad);
    gap: var(--s2);
  }

  .steps {
    margin-left: -17px;
  }

  .down {
    margin-left: auto;
  }
}
</style>
