<script setup lang="ts">
const { t, locale } = useI18n()
const route = useRoute('news-slug___en')
const localePath = useLocalePath()
const lang = computed(() => locale.value)
const slug = String(route.params.slug)
const { data } = await useAsyncData(`news:${slug}`, async () => {
  const [news, contact] = await Promise.all([siteContent.news(), siteContent.file('pages/contact')])
  const found = newsStory(newestFirst(news), slug)
  return found && { ...found, stand: contact?.careers.photo }
})
if (!data.value) throw createError({ status: 404, fatal: true })
const found = data.value

const title = computed(() => found.story.title[lang.value])
const photos = newsPhotos(found.story, found.stand)
const frameWidth = `${String(storyFrameWidth(photos))}px`
const links = computed(() =>
  [found.newer, found.older].map(
    (item) =>
      item && {
        to: localePath(`/news/${item.slug}`),
        title: unbrokenTitle(item.title[lang.value], lang.value),
        date: newsDate(item.date, lang.value),
      },
  ),
)
await usePageSeo(() => ({
  title: `${title.value} · ${t('nav.news')} · ${t('site.name')}`,
  description: newsSummary(found.story).excerpt?.[lang.value] ?? title.value,
  image: photos[0],
}))
</script>

<template>
  <article class="story">
    <PageColumn>
      <header>
        <NuxtLink :to="localePath('/news')" class="back"><i />{{ t('nav.news') }}</NuxtLink>
        <h1>{{ unbrokenTitle(title, lang) }}</h1>
        <p class="date">{{ newsDate(found.story.date, lang) }}</p>
      </header>
      <MediaViewer
        v-if="photos.length"
        class="photos"
        :style="{ maxWidth: frameWidth }"
        :photos="photos"
        :title="title"
        priority
        strip="row"
      />
      <div class="body">
        <template v-for="(block, n) in found.story.body" :key="n">
          <p v-if="block.type === 'paragraph'">{{ block.text[lang] }}</p>
        </template>
      </div>
      <nav v-if="found.newer || found.older" class="more" :aria-label="t('news.more')">
        <div v-for="(link, n) in links" :key="n">
          <NuxtLink v-if="link" :to="link.to">
            <h2>{{ link.title }}</h2>
            <span class="date">{{ link.date }}</span>
          </NuxtLink>
        </div>
      </nav>
    </PageColumn>
  </article>
</template>

<style scoped>
.story {
  padding-top: 80px;
}

.back {
  display: flex;
  align-items: center;
  gap: 12px;
  width: max-content;
  min-height: 44px;
  margin-bottom: var(--s4);
  color: var(--ink-3);
  font-size: var(--fs-small);
  transition: color 200ms var(--soft);
}

.back:hover {
  color: var(--hi);
}

.back:focus-visible {
  outline-offset: 4px;
}

.back i {
  width: 8px;
  height: 8px;
  border-bottom: 1.5px solid currentColor;
  border-left: 1.5px solid currentColor;
  transform: rotate(45deg);
}

.photos {
  margin-inline: auto;
}

h1 {
  font-size: var(--fs-head);
  line-height: 1.18;
}

.date {
  display: block;
  color: var(--ink-3);
  font-size: var(--fs-small);
  font-variant-numeric: tabular-nums;
}

header .date {
  margin-top: 12px;
  padding-bottom: var(--s4);
}

.body {
  max-width: 34em;
  padding-top: var(--s5);
  font-size: var(--fs-lead);
  line-height: 1.8;
}

.body p + p {
  margin-top: 1.1em;
}

.more {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 17em));
  margin-top: var(--s7);
}

.more > div {
  padding: var(--s4) 0;
  border-top: 1px solid var(--line);
}

.more > div:first-child {
  padding-right: var(--s5);
}

.more > div:nth-child(2) {
  padding-left: var(--s5);
  text-align: right;
}

.more > div:nth-child(2) h2 {
  margin-left: auto;
}

.more a {
  display: block;
}

.more a:hover h2,
.more a:focus-visible h2 {
  color: var(--hi);
}

.more h2 {
  width: fit-content;
  max-width: 100%;
  font-size: var(--fs-name);
  line-height: 1.3;
  transition: color 200ms var(--soft);
}

.more .date {
  margin-top: var(--s2);
}

@media (min-width: 761px) {
  .more {
    font-size: var(--fs-lead);
  }
}

@media (max-width: 760px) {
  .story {
    padding-top: 64px;
  }

  .body {
    font-size: var(--fs-body);
  }

  .more {
    display: block;
  }

  .more > div:nth-child(2) h2 {
    margin-left: 0;
  }

  .more > div:first-child {
    padding-right: 0;
  }

  .more > div:nth-child(2) {
    padding-left: 0;
    text-align: left;
  }

  .more > div:empty {
    display: none;
  }
}
</style>
