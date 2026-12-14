<script setup lang="ts">
import './project-transitions.css'
import type { Image } from '~~/shared/schema/content'
import { FIRST_SCREEN, TILE_SIZES, tileSizes } from '~/composables/useProjects'

export interface Tile {
  slug: string
  to: string
  title: string
  place: string
  cover: Image
}

const props = defineProps<{ tiles: Tile[]; carried: string | null }>()
defineEmits<{ open: [slug: string] }>()

const sizes = computed(() => tileSizes(props.tiles.length))
const firstScreen = new Set(props.tiles.slice(0, FIRST_SCREEN).map((tile) => tile.slug))
</script>

<template>
  <div class="grid">
    <ProjectTile
      v-for="(tile, i) in tiles"
      :key="tile.slug"
      :to="tile.to"
      :title="tile.title"
      :place="tile.place"
      :cover="tile.cover"
      :size="sizes[i]!"
      :sizes="TILE_SIZES[sizes[i]!]"
      :priority="firstScreen.has(tile.slug)"
      :carried="tile.slug === carried"
      @open="$emit('open', tile.slug)"
    />
  </div>
</template>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-auto-rows: clamp(200px, 19vw, 380px);
  grid-auto-flow: dense;
  gap: 3px;
}

@media (max-width: 760px) {
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-auto-rows: calc((100vw - 2 * var(--pad)) * 0.46);
    padding: 0 var(--pad);
  }
}
</style>
