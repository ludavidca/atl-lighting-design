<script setup lang="ts">
import type { Locale } from '~~/shared/schema/locales'
import type { AwardItem } from '~/components/awards/AwardYear.vue'
import type { AwardEntry, AwardLine } from '~/composables/useAwards'

const FIRST_SCREEN = 2

const { t, locale } = useI18n()
const localePath = useLocalePath()
const lang = computed(() => locale.value as Locale)
const { data: years } = await useAwardYears(() => lang.value)
const root = useTemplateRef<HTMLElement>('root')
useReveal(root)
useHead({ title: () => `${t('nav.awards')} · ${t('site.name')}` })

const prize = (line: AwardLine) => {
  const name = line.name[lang.value]
  return line.result === 'shortlisted' ? t('awards.shortlisted', { name }) : name
}

const item = (entry: AwardEntry, index: number): AwardItem => ({
  key: entry.key,
  title: entry.title[lang.value],
  lines: entry.lines.map(prize),
  bodies: entry.bodies.map((body) => body[lang.value]).join(' · '),
  to: entry.project && localePath(`/projects/${entry.project.slug}`),
  image: entry.project?.image,
  priority: index < FIRST_SCREEN,
})

const shown = computed(() => {
  let count = 0
  return years.value.map(({ year, entries }) => ({
    year,
    items: entries.map((entry) => item(entry, count++)),
  }))
})
</script>

<template>
  <div ref="root" class="awards-page">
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
