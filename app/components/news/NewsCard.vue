<script setup lang="ts">
import type { Image } from '~~/shared/schema/content'

type Variant = 'lead' | 'card' | 'row'

const props = withDefaults(
  defineProps<{
    to: string
    title: string
    excerpt?: string
    date: string
    image?: Image
    variant: Variant
    priority?: boolean
  }>(),
  { excerpt: undefined, image: undefined, priority: false },
)

const SIZES: Record<Variant, string> = {
  lead: '(max-width: 1000px) calc(100vw - 40px), 66vw',
  card: '(max-width: 760px) calc(100vw - 40px), (max-width: 1000px) 50vw, 33vw',
  row: '(max-width: 760px) calc(100vw - 40px), (max-width: 1000px) 50vw, 192px',
}
</script>

<template>
  <NuxtLink :to="to" class="news-card" :class="variant" data-reveal>
    <span v-if="variant === 'row'" class="date">{{ date }}</span>
    <span
      class="photo"
      :class="{ placeholder: !image }"
      data-reveal-photo
      :data-lift="image ? 'framed' : undefined"
    >
      <AppImage
        v-if="image"
        :image="image"
        :alt="title"
        :sizes="SIZES[props.variant]"
        :priority="priority"
        fill
      />
      <span v-else aria-hidden="true">{{ $t('news.placeholder') }}</span>
    </span>
    <span class="words">
      <h2>{{ title }}</h2>
      <span v-if="excerpt" class="excerpt">{{ excerpt }}</span>
      <span v-if="variant !== 'row'" class="date">{{ date }}</span>
    </span>
  </NuxtLink>
</template>

<style scoped>
.news-card {
  display: block;
}

.news-card:hover {
  color: inherit;
}

.news-card:hover h2,
.news-card:focus-visible h2 {
  color: var(--hi);
}

h2 {
  width: fit-content;
  max-width: 100%;
  font-size: var(--fs-name);
  line-height: 1.3;
  transition: color 200ms var(--soft);
}

:lang(zh-Hans) h2 {
  line-height: 1.42;
}

.words,
.excerpt,
.date {
  display: block;
}

.excerpt {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  color: var(--ink-2);
  text-wrap: pretty;
}

.date {
  color: var(--ink-3);
  font-size: var(--fs-small);
  font-variant-numeric: tabular-nums;
}

.photo {
  position: relative;
  display: block;
  justify-self: stretch;
  overflow: hidden;
  background: var(--surface);
}

.placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--line);
  font-family: var(--f-display);
  font-size: clamp(28px, 3vw, 44px);
  letter-spacing: 0.08em;
}

.lead {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  column-gap: var(--s6);
  padding: var(--s4) 0 var(--s5);
  border-top: 1px solid var(--line);
}

.lead .photo {
  grid-column: 1 / span 2;
  aspect-ratio: 2 / 1;
  max-height: 44vh;
}

.lead .words {
  grid-column: 3;
}

.lead h2 {
  font-size: clamp(25px, 2vw, 28px);
  line-height: 1.25;
}

:lang(zh-Hans) .lead h2 {
  font-size: clamp(23px, 1.8vw, 26px);
  line-height: 1.42;
}

.lead .excerpt {
  margin-top: var(--s3);
  font-size: var(--fs-body);
  line-height: 1.7;
  -webkit-line-clamp: 4;
}

.lead .date {
  margin-top: var(--s3);
}

.card {
  display: flex;
  flex-direction: column;
  padding: var(--s4) 0 var(--s5);
}

.card .photo {
  aspect-ratio: 16 / 9;
  margin-bottom: var(--s3);
}

.card .excerpt {
  margin-top: 12px;
  font-size: var(--fs-small);
}

.card .date {
  margin-top: var(--s3);
}

.row {
  display: grid;
  grid-template-columns: calc((100% - 2 * var(--s6)) / 3) minmax(0, 1fr) 192px;
  column-gap: var(--s6);
  align-items: start;
  padding: var(--s5) 0;
  border-bottom: 1px solid var(--line);
}

.row > .date {
  padding-top: var(--s2);
}

.row .photo {
  grid-column: 3;
  grid-row: 1;
  aspect-ratio: 3 / 2;
}

.row .words {
  grid-column: 2;
  grid-row: 1;
}

.row .excerpt {
  max-width: 72ch;
  margin-top: 12px;
  -webkit-line-clamp: 2;
}

.row .placeholder {
  font-size: 20px;
}

@media (max-width: 1000px) {
  .lead,
  .card,
  .row {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    padding: var(--s5) 0 0;
    border: 0;
  }

  .lead {
    padding: 0 0 var(--s5);
    border-bottom: 1px solid var(--line);
  }

  .lead .photo {
    max-height: none;
    margin-bottom: var(--s4);
  }

  .lead h2,
  :lang(zh-Hans) .lead h2 {
    font-size: clamp(24px, 3.4vw, 30px);
  }

  .lead h2 {
    line-height: 1.22;
  }

  .lead .excerpt {
    margin-top: 12px;
  }

  .lead .date {
    margin-top: 12px;
  }

  .card .photo,
  .row .photo {
    order: -1;
    aspect-ratio: 3 / 2;
    margin: 0 0 var(--s3);
  }

  .card .excerpt,
  .row .excerpt {
    display: none;
  }

  .card .date {
    margin-top: var(--s2);
  }

  .row > .date {
    order: 1;
    padding: 0;
    margin-top: var(--s2);
  }

  .row .placeholder {
    font-size: clamp(28px, 3vw, 44px);
  }
}

@media (max-width: 760px) {
  .lead {
    padding-bottom: var(--s4);
  }

  .lead .photo {
    margin-bottom: var(--s3);
  }

  .lead h2 {
    font-size: 21px;
    line-height: 1.3;
  }

  :lang(zh-Hans) .lead h2 {
    font-size: 20px;
    line-height: 1.45;
  }

  .lead .excerpt {
    margin-top: var(--s2);
    -webkit-line-clamp: 2;
  }

  .lead .date {
    margin-top: var(--s2);
  }

  .card,
  .row {
    padding-top: var(--s4);
  }

  .card .photo,
  .row .photo {
    aspect-ratio: 16 / 9;
  }
}
</style>
