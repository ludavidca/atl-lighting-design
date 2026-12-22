<script setup lang="ts">
import type { PagerLink, ProjectSummary } from '~/composables/useProjects'

const { t, locale } = useI18n()
const route = useRoute()
const localePath = useLocalePath()
const data = await useProject(String(route.params.slug))
const carried = useCarriedPhoto()
if (carried.value.slug !== route.params.slug) carried.value = { slug: null, top: 0 }

const page = data.value
if (!page) throw createError({ status: 404, fatal: true })
const project = page.project
const title = computed(() => project.title[locale.value])

useHead({ title: () => `${title.value} · ${t('site.name')}` })

const awards = computed(() => page.awards[locale.value])

const link = (item: ProjectSummary | undefined, label: string): PagerLink | undefined =>
  item && {
    to: localePath(`/projects/${item.slug}`),
    title: item.title[locale.value],
    cover: item.cover,
    label,
  }
const previous = computed(() => link(page.previous, t('projects.previous')))
const next = computed(() => link(page.next, t('projects.next')))
</script>

<template>
  <ProjectArticle
    :project="project"
    :category="page.category"
    :awards="awards"
    :back-to="localePath('/projects')"
    :previous="previous"
    :next="next"
  />
</template>
