<script setup lang="ts">
import type { PagerLink } from '~/composables/useProjects'

defineProps<{ label: string; previous: PagerLink; next: PagerLink }>()

const SIZES = '(max-width: 760px) 50vw, 144px'
</script>

<template>
  <nav class="pager" :aria-label="label">
    <NuxtLink
      v-for="(link, i) in [previous, next]"
      :key="i"
      :to="link.to"
      :class="i ? 'next' : 'previous'"
    >
      <span class="photo" data-lift="framed"
        ><AppImage :image="link.cover" alt="" :sizes="SIZES" fill
      /></span>
      <span class="words">
        <small class="kicker">{{ link.label }}</small>
        <span class="name">{{ link.title }}</span>
      </span>
    </NuxtLink>
  </nav>
</template>

<style scoped>
.pager {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--s5);
  padding-top: var(--s5);
  box-shadow: inset 0 1px var(--line);
}

a {
  display: flex;
  align-items: center;
  gap: var(--s4);
  min-width: 0;
  color: var(--ink);
}

.next {
  flex-direction: row-reverse;
  text-align: right;
}

.photo {
  position: relative;
  flex: none;
  width: 144px;
  height: 96px;
}

.words {
  min-width: 0;
}

small {
  display: block;
  margin-bottom: var(--s2);
}

.name {
  display: block;
  font-family: var(--f-display);
  font-size: var(--fs-name);
  font-weight: 400;
  line-height: 1.25;
  text-wrap: balance;
  overflow-wrap: anywhere;
  transition: color 200ms var(--soft);
}

:lang(zh-Hans) .name {
  font-weight: 500;
}

a:focus-visible .name {
  color: var(--hi);
}

@media (hover: hover) {
  a:hover .name {
    color: var(--hi);
  }
}

@media (min-width: 761px) and (max-width: 1100px) {
  .photo {
    width: 96px;
    height: 64px;
  }
}

@media (max-width: 760px) {
  .pager {
    gap: 12px;
    padding-top: var(--s4);
  }

  a,
  .next {
    flex-direction: column;
    align-items: flex-start;
    align-self: start;
    gap: 12px;
  }

  .next {
    align-items: flex-end;
  }

  .photo {
    width: 100%;
    height: auto;
    aspect-ratio: 3 / 2;
  }

  .name {
    font-size: var(--fs-body);
  }
}
</style>
