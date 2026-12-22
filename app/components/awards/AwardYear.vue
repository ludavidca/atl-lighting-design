<script setup lang="ts">
import { NuxtLink } from '#components'
import type { AwardItem } from '~/composables/useAwards'

defineProps<{ year: number; items: AwardItem[] }>()

const SIZES = '(max-width: 760px) calc(100vw - 40px), (max-width: 1000px) 50vw, 360px'
</script>

<template>
  <section :id="`y${year}`" class="award-year">
    <h2 class="year">{{ year }}</h2>
    <div class="entries">
      <component
        :is="item.to ? NuxtLink : 'div'"
        v-for="item in items"
        :key="item.key"
        :to="item.to"
        class="entry"
        data-reveal
      >
        <span class="words">
          <h3 class="name">{{ item.title }}</h3>
          <span v-for="(line, n) in item.lines" :key="n" class="prize">{{ line }}</span>
          <span
            v-if="item.bodies"
            class="kicker"
            :class="{ asis: item.bodies.includes('[d]arc') }"
            >{{ item.bodies }}</span
          >
        </span>
        <span v-if="item.image" class="photo" data-reveal-photo data-lift="photo">
          <AppImage :image="item.image" alt="" :sizes="SIZES" :priority="item.priority" fill />
        </span>
      </component>
    </div>
  </section>
</template>

<style scoped>
.award-year {
  scroll-margin-top: 80px;
  display: grid;
  grid-template-columns: minmax(160px, 24%) minmax(0, 1fr);
  border-top: 1px solid #4a4740;
}

.year {
  position: sticky;
  top: 64px;
  align-self: start;
  padding: var(--s4) 0;
  font-size: clamp(30px, 2.5vw, 36px);
  font-variant-numeric: lining-nums;
  line-height: 1;
}

.entry {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 24px 48px;
  width: 100%;
  padding: var(--s4) 0;
}

.entry + .entry {
  border-top: 1px solid var(--line);
}

a.entry:hover {
  color: inherit;
}

a.entry:focus-visible {
  outline-offset: 4px;
}

a.entry:is(:hover, :focus-visible) .name {
  color: var(--hi);
}

.words {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
  max-width: 36em;
}

:lang(zh-Hans) .words {
  max-width: 42em;
}

.name {
  width: fit-content;
  max-width: 100%;
  font-size: clamp(21px, 1.7vw, 24px);
  line-height: 1.3;
  transition: color 200ms var(--soft);
}

:lang(zh-Hans) .name {
  font-size: clamp(20px, 1.55vw, 22px);
  line-height: 1.42;
}

.prize {
  color: var(--ink-2);
  font-size: 17px;
  line-height: 1.7;
  text-wrap: pretty;
}

.kicker {
  margin-top: 4px;
}

.kicker.asis {
  text-transform: none;
}

.photo {
  position: relative;
  display: block;
  flex: none;
  width: clamp(240px, 25vw, 360px);
  aspect-ratio: 3 / 2;
  overflow: hidden;
  background: #151518;
}

@media (max-width: 1000px) {
  .award-year {
    display: block;
  }

  .year {
    position: static;
    padding: var(--s4) 0 var(--s3);
    color: var(--ink-3);
    font-size: 28px;
  }

  .entries {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: var(--s4);
    align-items: start;
  }

  .entry {
    flex-direction: column-reverse;
    justify-content: flex-end;
    gap: var(--s3);
    padding: 0 0 var(--s5);
  }

  .entry + .entry {
    border-top: 0;
  }

  .photo {
    width: 100%;
  }

  .name,
  :lang(zh-Hans) .name {
    font-size: 20px;
  }

  .prize {
    font-size: 16px;
  }
}

@media (max-width: 760px) {
  .year {
    position: sticky;
    top: 0;
    z-index: 2;
    margin: 0 calc(var(--pad) * -1);
    padding: var(--s3) var(--pad) 12px;
    background: var(--bg);
    color: var(--ink);
    transition: top var(--change) var(--soft);
  }

  :root[data-header='shown'][data-header-shade='over'] .year {
    top: 56px;
  }

  :root:is(.leaving, .vt-page) .year {
    transition: none;
  }

  .year::after {
    position: absolute;
    top: 100%;
    right: 0;
    left: 0;
    height: 20px;
    background: linear-gradient(var(--bg), rgb(11 11 13 / 0));
    content: '';
    pointer-events: none;
  }

  .entries {
    grid-template-columns: minmax(0, 1fr);
    padding-top: var(--s2);
  }

  .words {
    gap: 6px;
  }

  .prize {
    font-size: 15px;
    line-height: 1.55;
  }

  .kicker {
    margin-top: 6px;
  }

  .entry {
    padding-bottom: var(--s6);
  }
}
</style>
