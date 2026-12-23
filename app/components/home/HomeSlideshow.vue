<script setup lang="ts">
import type { Image } from '~~/shared/schema/content'

export interface Slide {
  image: Image
  link?: { to: string; title: string; place: string }
}

const props = defineProps<{ slides: Slide[]; aboutId: string }>()

const ADVANCE = 5000

const { t } = useI18n()
const nuxtApp = useNuxtApp()
const index = ref(0)
const paused = ref(false)
const arriving = import.meta.server || nuxtApp.isHydrating

const total = computed(() => props.slides.length)
const many = computed(() => total.value > 1)
const current = computed(() => props.slides[index.value] ?? props.slides[0])

const kept = ref(new Set<number>([0]))
watch(index, (at) => {
  for (const step of [0, 1]) kept.value.add(stepIndex(at, step, total.value))
})
const shown = computed(() =>
  props.slides.map((slide, n) => ({ slide, n })).filter(({ n }) => kept.value.has(n)),
)

let timer: ReturnType<typeof setInterval> | undefined
let still: MediaQueryList | undefined

function restart() {
  clearInterval(timer)
  timer = undefined
  if (!many.value || paused.value || still?.matches) return
  timer = setInterval(() => {
    if (!document.hidden) index.value = stepIndex(index.value, 1, total.value)
  }, ADVANCE)
}

function step(by: number) {
  index.value = stepIndex(index.value, by, total.value)
  restart()
}

function togglePause() {
  paused.value = !paused.value
  restart()
}

onMounted(() => {
  still = window.matchMedia('(prefers-reduced-motion: reduce)')
  still.addEventListener('change', restart)
  kept.value.add(stepIndex(0, 1, total.value))
  restart()
})
onBeforeUnmount(() => {
  clearInterval(timer)
  still?.removeEventListener('change', restart)
})

function onKey(event: KeyboardEvent) {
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
    class="slideshow"
    :class="{ arriving }"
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
      fill
    />
    <div class="shade" />
    <NuxtLink v-if="current?.link" :key="index" class="caption" :to="current.link.to">
      <span class="title">{{ current.link.title }}</span>
      <span class="place kicker">{{ current.link.place }}</span>
    </NuxtLink>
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
  transition: opacity 1.2s var(--soft);
}

.slide.current {
  opacity: 1;
}

.arriving .slide:first-child {
  animation: arrive 1280ms var(--out) both;
}

@keyframes arrive {
  from {
    opacity: 0;
    filter: brightness(0.15);
  }

  45% {
    opacity: 1;
  }

  to {
    filter: brightness(1);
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
  animation: fade-in var(--change) var(--out) both;
}

.caption .title {
  display: block;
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
  text-shadow: 0 1px 8px rgb(0 0 0 / 0.9);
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

.pause i {
  box-sizing: border-box;
  opacity: 0.8;
}

.bars {
  width: 8px;
  height: 12px;
  border-right: 1.5px solid;
  border-left: 1.5px solid;
}

.play {
  width: 0;
  height: 0;
  border-top: 6px solid transparent;
  border-bottom: 6px solid transparent;
  border-left: 10px solid;
}

.down {
  display: flex;
  align-items: center;
  min-height: 44px;
  font-size: var(--fs-small);
}

.down::after {
  content: '↓' / '';
  margin-left: 0.3em;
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
    margin-left: -12px;
  }

  .down {
    margin-left: auto;
  }
}
</style>
