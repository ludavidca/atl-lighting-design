<script setup lang="ts">
const ART = { width: 2200, height: 1662, scale: 1.136, shift: 0.0697 }
const TILES = [
  { tile: 'peopleCentric', box: [640, 114, 1571, 802] },
  { tile: 'purposeDriven', box: [135, 841, 1064, 1529] },
  { tile: 'sustainability', box: [1093, 843, 2072, 1532] },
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

const tiles = TILES.map(({ tile, box }) => ({
  tile,
  style: place(box),
  avif: srcset(tile, 'avif'),
  webp: srcset(tile, 'webp'),
}))

const lit = ref(-1)
const dim = (n: number) => lit.value > -1 && n !== lit.value

function hover(event: PointerEvent, n: number) {
  if (event.pointerType === 'mouse') lit.value = n
}
function leave(event: PointerEvent) {
  if (event.pointerType === 'mouse') lit.value = -1
}
</script>

<template>
  <div class="values-art" role="img" :aria-label="t('home.valuesArt')">
    <div
      v-for="({ tile, style, avif, webp }, n) in tiles"
      :key="tile"
      class="tile"
      :style="style"
      @pointerenter="hover($event, n)"
      @pointerleave="leave"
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
    </div>
  </div>
</template>

<style scoped>
.values-art {
  position: relative;
  aspect-ratio: 2200 / calc(1662 * 1.136);
}

.tile {
  position: absolute;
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
