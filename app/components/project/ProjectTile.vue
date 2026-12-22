<script setup lang="ts">
import type { Image } from '~~/shared/schema/content'
import type { TileSize } from '~/composables/useProjects'

defineProps<{
  slug: string
  to: string
  title: string
  place: string
  cover: Image
  size: TileSize
  edge: boolean
  sizes: string
  priority: boolean
  carried: boolean
}>()
defineEmits<{ open: [] }>()
</script>

<template>
  <NuxtLink :to="to" class="tile" :class="[size, { carried, edge }]" @click="$emit('open')">
    <AppImage :image="cover" alt="" :sizes="sizes" :priority="priority" fill />
    <span class="label" :style="{ '--name': `name-${slug}` }">
      <span class="name">{{ title }}</span>
      <span v-if="place" class="place kicker">{{ place }}</span>
    </span>
  </NuxtLink>
</template>

<style scoped>
.tile {
  position: relative;
  display: block;
  min-width: 0;
  overflow: hidden;
  background: var(--surface);
  color: var(--ink);
}

.big {
  grid-row: span 2;
  grid-column: span 2;
}

.big-right {
  grid-row: span 2;
  grid-column: 3 / span 2;
}

.wide {
  grid-column: span 2;
}

.full {
  grid-row: span 2;
  grid-column: 1 / -1;
}

.carried :deep(.app-image) {
  view-transition-name: project-photo;
}

.label {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  isolation: isolate;
  display: block;
  padding: var(--s7) 12px var(--s3) var(--s4);
  background: linear-gradient(rgb(8 8 10 / 0), rgb(8 8 10 / 0.78));
}

html[data-names='out'] .label {
  view-transition-name: var(--name);
}

html[data-names='in'] .label {
  animation: fade-in var(--names-in) var(--out) var(--names-in) both;
}

.big .label,
.big-right .label,
.full .label {
  padding: 110px var(--s5) var(--s4);
}

@media (min-width: 761px) {
  .edge .label {
    padding-left: var(--pad);
  }

  :lang(zh-Hans) .place {
    letter-spacing: 0.05em;
  }
}

.name {
  display: block;
  width: fit-content;
  max-width: 100%;
  font-family: var(--f-display);
  font-size: var(--fs-name);
  line-height: 1.25;
  text-wrap: balance;
  overflow-wrap: anywhere;
  transition: color 200ms var(--soft);
}

.big .name,
.big-right .name,
.full .name {
  font-size: var(--fs-head);
}

.place {
  display: block;
  margin-top: var(--s2);
  color: var(--ink-2);
  font-size: var(--fs-label);
  letter-spacing: 0.14em;
}

.tile:focus-visible::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 6;
  pointer-events: none;
  border: 3px solid var(--ink);
  box-shadow: inset 0 0 0 2px var(--bg);
}

.tile:focus-visible .name {
  color: var(--hi);
}

@media (hover: hover) {
  .tile:hover .name {
    color: var(--hi);
  }
}

.tile :deep(img) {
  transition: transform 1.4s var(--soft);
}

.tile:hover :deep(img) {
  transform: scale(1.02);
}

@media (max-width: 760px) {
  .big-right {
    grid-column: span 2;
  }

  .label {
    padding: var(--s6) 12px 12px;
    background: linear-gradient(rgb(8 8 10 / 0), rgb(8 8 10 / 0.72) 55%, rgb(8 8 10 / 0.9));
  }

  .name {
    font-size: var(--fs-small);
  }

  .place {
    margin-top: var(--s1);
    font-size: 11px;
    letter-spacing: 0.06em;
  }

  .big .label,
  .big-right .label,
  .full .label,
  .wide .label {
    padding: var(--s8) var(--s3) var(--s3);
  }

  .big .name,
  .big-right .name,
  .full .name,
  .wide .name {
    font-size: var(--fs-name);
  }
}
</style>
