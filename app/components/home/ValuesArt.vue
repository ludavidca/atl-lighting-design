<script setup lang="ts">
const TILES = [
  { tile: 'peopleCentric', word: 'art' },
  { tile: 'purposeDriven', word: 'technology' },
  { tile: 'sustainability', word: 'lighting' },
] as const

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

const tiles = TILES.map(({ tile, word }) => ({
  tile,
  word,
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
  if (event instanceof KeyboardEvent && event.key !== 'Escape') return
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
      v-for="({ tile, word, avif, webp }, n) in tiles"
      :key="tile"
      type="button"
      class="tile"
      :class="tile"
      :aria-label="t(`home.tiles.${word}`)"
      :aria-pressed="held === n"
      @pointerenter="hover($event, n)"
      @pointerleave="leave"
      @focus="focus($event, n)"
      @blur="lit = held"
      @click="hold(held === n ? -1 : n)"
    >
      <picture>
        <source type="image/avif" :srcset="avif" sizes="(max-width: 760px) 50vw, 25vw" />
        <img
          :srcset="webp"
          sizes="(max-width: 760px) 50vw, 25vw"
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
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.tile {
  position: relative;
  display: block;
  grid-column: span 2;
  min-height: 0;
  -webkit-tap-highlight-color: transparent;
}

.tile:focus {
  outline: none;
}

.tile:focus-visible {
  outline: 2px solid var(--ink);
  outline-offset: 2px;
}

.peopleCentric {
  grid-column: 2 / span 2;
}

img {
  display: block;
  width: 100%;
  height: auto;
  mix-blend-mode: lighten;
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
