<script setup lang="ts">
import type { NewsSummary } from '~/composables/useNews'

const { t, locale } = useI18n()
const localePath = useLocalePath()
const lang = computed(() => locale.value)
const { data: news } = await useAsyncData(
  'news',
  async () => {
    const [news, contact] = await Promise.all([
      siteContent.news(),
      siteContent.file('pages/contact'),
    ])
    return newestFirst(news).map((item) => newsSummary(item, contact?.careers.photo))
  },
  { default: () => [] },
)
const layout = computed(() => newsLayout(news.value))
const root = useTemplateRef<HTMLElement>('root')
useReveal(root)
useHead({ title: () => `${t('nav.news')} · ${t('site.name')}` })

const card = (item: NewsSummary) => ({
  to: localePath(`/news/${item.slug}`),
  title: item.title[lang.value],
  excerpt: item.excerpt?.[lang.value],
  date: newsDate(item.date, lang.value),
  image: item.image,
})
</script>

<template>
  <div ref="root" class="news-page" data-reveal-root>
    <PageTitle>{{ t('nav.news') }}</PageTitle>
    <div class="list">
      <NewsCard v-if="layout.lead" v-bind="card(layout.lead)" variant="lead" priority />
      <div v-if="layout.cards.length" class="cards">
        <NewsCard
          v-for="(item, n) in layout.cards"
          :key="item.slug"
          v-bind="card(item)"
          variant="card"
          :priority="n === 0"
        />
      </div>
      <div v-if="layout.rows.length" class="rows">
        <NewsCard v-for="item in layout.rows" :key="item.slug" v-bind="card(item)" variant="row" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.news-page :deep(.page-title) {
  padding-bottom: var(--s3);
}

.list {
  max-width: calc(1440px + var(--pad) * 2);
  padding: 0 var(--pad);
}

.cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  column-gap: var(--s6);
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
}

.rows > :last-child {
  padding-bottom: 0;
  border-bottom: 0;
}

@media (max-width: 1000px) and (min-width: 761px) {
  .news-page :deep(.page-title) {
    padding-bottom: var(--s4);
  }
}

@media (max-width: 760px) {
  .news-page :deep(.page-title) {
    padding-bottom: var(--s2);
  }
}

@media (max-width: 1000px) {
  .list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: var(--s4);
    align-items: start;
  }

  .list > :first-child {
    grid-column: 1 / -1;
  }

  .cards,
  .rows {
    display: contents;
  }
}

@media (max-width: 760px) {
  .list {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
