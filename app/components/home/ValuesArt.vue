<script setup lang="ts">
const ART = { width: 2200, height: 1662, scale: 1.136, shift: 0.0697 }
const TILES = [
  { tile: 'peopleCentric', word: 'art', box: [640, 114, 1571, 802] },
  { tile: 'purposeDriven', word: 'technology', box: [135, 841, 1064, 1529] },
  { tile: 'sustainability', word: 'lighting', box: [1093, 843, 2072, 1532] },
] as const

const percent = (value: number) => `${String(value * 100)}%`
const place = ([left = 0, top = 0, right = 0, bottom = 0]: readonly number[]) => ({
  left: percent((left / ART.width) * ART.scale - ART.shift),
  top: percent(top / ART.height),
  width: percent(((right - left) / ART.width) * ART.scale),
  height: percent((bottom - top) / ART.height),
})

const files = import.meta.glob<string>('~/assets/images/values/*/*.{avif,webp}', {
  eager: true,
  import: 'default',
  query: '?url',
})

const { t } = useI18n()

const srcset = (tile: string, format: 'avif' | 'webp') =>
  Object.entries(files)
    .map(([path, url]) => ({ match: path.match(/\/(\w+)\/(\d+)\.(\w+)$/), url }))
    .filter(({ match }) => match?.[1] === tile && match[3] === format)
    .map(({ match, url }) => ({ width: Number(match?.[2]), url }))
    .sort((a, b) => a.width - b.width)
    .map(({ width, url }) => `${url} ${String(width)}w`)
    .join(', ')

const tiles = TILES.map(({ tile, word, box }) => ({
  tile,
  word,
  style: place(box),
  avif: srcset(tile, 'avif'),
  webp: srcset(tile, 'webp'),
}))

const held = ref(-1)
const lit = ref(-1)
const dim = (n: number) => lit.value > -1 && n !== lit.value

function hover(event: PointerEvent, n: number) {
  if (event.pointerType === 'mouse') lit.value = n
}
function leave(event: PointerEvent) {
  if (event.pointerType === 'mouse') lit.value = held.value
}
function focus(event: FocusEvent, n: number) {
  if ((event.target as HTMLElement).matches(':focus-visible')) lit.value = n
}
function hold(n: number) {
  held.value = n
  lit.value = n
}
function release(event: Event) {
  if (held.value < 0) return
  if (event instanceof KeyboardEvent) {
    if (event.key === 'Escape') hold(-1)
    return
  }
  if (event.target instanceof Element && event.target.closest('.tile')) return
  hold(-1)
}

onMounted(() => {
  document.addEventListener('pointerdown', release)
  document.addEventListener('keydown', release)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', release)
  document.removeEventListener('keydown', release)
})
</script>

<template>
  <div class="values-art" role="group" :aria-label="t('home.valuesArt')">
    <button
      v-for="({ tile, word, style, avif, webp }, n) in tiles"
      :key="tile"
      type="button"
      class="tile"
      :style="style"
      :aria-label="t(`home.tiles.${word}`)"
      :aria-pressed="held === n"
      @pointerenter="hover($event, n)"
      @pointerleave="leave"
      @focus="focus($event, n)"
      @blur="lit = held"
      @click="hold(held === n ? -1 : n)"
    >
      <picture>
        <source type="image/avif" :srcset="avif" sizes="(max-width: 760px) 48vw, 24vw" />
        <img
          :srcset="webp"
          sizes="(max-width: 760px) 48vw, 24vw"
          alt=""
          width="1100"
          height="800"
        />
      </picture>
      <i data-shade aria-hidden="true" :class="{ dim: dim(n) }" />
    </button>
  </div>
</template>

<style scoped>
.values-art {
  position: relative;
  aspect-ratio: 2200 / calc(1662 * 1.136);
}

.tile {
  position: absolute;
  display: block;
  padding: 0;
  -webkit-tap-highlight-color: transparent;
}

.tile:focus {
  outline: none;
}

.tile:focus-visible {
  outline: 2px solid var(--ink);
  outline-offset: 2px;
}

img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

[data-shade] {
  position: absolute;
  inset: 0;
  background: var(--bg);
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--travel) var(--soft);
}

[data-shade].dim {
  opacity: 0.68;
  transition-duration: var(--change);
}

@media print {
  [data-shade] {
    display: none;
  }
}
</style>
