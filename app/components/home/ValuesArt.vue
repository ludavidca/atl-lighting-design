<script setup lang="ts">
const TILES = ['peopleCentric', 'purposeDriven', 'sustainability'] as const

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

const tiles = TILES.map((tile) => ({
  tile,
  avif: srcset(tile, 'avif'),
  webp: srcset(tile, 'webp'),
}))
</script>

<template>
  <div class="values-art" role="img" :aria-label="t('home.valuesArt')">
    <picture v-for="{ tile, avif, webp } in tiles" :key="tile" :class="tile" data-shade>
      <source type="image/avif" :srcset="avif" sizes="(max-width: 760px) 50vw, 25vw" />
      <img :srcset="webp" sizes="(max-width: 760px) 50vw, 25vw" alt="" width="1100" height="800" />
    </picture>
  </div>
</template>

<style scoped>
.values-art {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

picture {
  position: relative;
  grid-column: span 2;
}

picture::after {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--bg);
  opacity: 0;
  transition: opacity var(--travel) var(--soft);
  pointer-events: none;
}

@media (hover: hover) {
  .values-art:has(picture:hover) picture:not(:hover)::after {
    opacity: 0.68;
    transition-duration: var(--change);
  }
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
</style>
