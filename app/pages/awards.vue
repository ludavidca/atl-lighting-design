<script setup lang="ts">
import type { AwardEntry, AwardItem, AwardPrize } from '~/composables/useAwards'

const FIRST_SCREEN = 2

const { t, locale } = useI18n()
const localePath = useLocalePath()
const lang = computed(() => locale.value)
const { data: years } = await useAsyncData(
  () => `awards:${lang.value}`,
  async () => {
    const [content, projects] = await Promise.all([
      siteContent.file('awards'),
      siteContent.projects(),
    ])
    return content ? awardYears(content, projects, lang.value) : []
  },
  { default: () => [] },
)
const root = useTemplateRef<HTMLElement>('root')
useReveal(root)
await usePageSeo(() => ({
  title: `${t('nav.awards')} · ${t('site.name')}`,
  description: t('seo.awards'),
}))

const prize = (line: AwardPrize) => {
  const name = line.name[lang.value]
  const text = line.result === 'shortlisted' ? t('awards.shortlisted', { name }) : name
  return unbrokenTitle(text, lang.value)
}

const first = computed(() => firstScreenPhotos(years.value, FIRST_SCREEN))

const item = (entry: AwardEntry): AwardItem => ({
  key: entry.key,
  title: unbrokenTitle(entry.title[lang.value], lang.value),
  lines: entry.lines.map(prize),
  bodies: lang.value === 'en' ? entry.bodies.map((body) => body.en).join(' · ') : '',
  to: entry.project && localePath(`/projects/${entry.project.slug}`),
  image: entry.project?.image,
  priority: first.value.has(entry),
})

const shown = computed(() =>
  years.value.map(({ year, entries }) => ({ year, items: entries.map(item) })),
)
</script>

<template>
  <div ref="root" class="awards-page" data-reveal-root>
    <PageTitle>{{ t('nav.awards') }}</PageTitle>
    <div class="list">
      <AwardYear v-for="group in shown" :key="group.year" :year="group.year" :items="group.items" />
    </div>
  </div>
</template>

<style scoped>
.list {
  padding: 0 var(--pad);
}
</style>
