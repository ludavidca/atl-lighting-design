<script setup lang="ts">
import type { Origin, PagerLink, ProjectSummary } from '~/composables/useProjects'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const localePath = useLocalePath()
const nuxtApp = useNuxtApp()
const data = await useProject(String(route.params.slug))

const page = data.value
if (!page) throw createError({ status: 404, fatal: true })
const project = page.project
const title = computed(() => project.title[locale.value])
const description = computed(() => {
  const about = { title: title.value, place: project.location[locale.value] }
  const text = project.description?.[locale.value]
  return text ? t('seo.projectText', { ...about, text }) : t('seo.project', about)
})

await usePageSeo(() => ({
  title: `${title.value} · ${t('nav.projects')} · ${t('site.name')}`,
  description: description.value,
  image: project.cover,
}))

const origin = useState<Origin>('projects:origin', () => 'projects')
if (import.meta.client && !nuxtApp.isHydrating) {
  origin.value = arrivedFrom(router.options.history.state.back, origin.value)
}
const historyBack =
  import.meta.client && returnsByHistory(router.options.history.state.back, origin.value)
const remembered = useCategoryMemory()

const back = computed(() =>
  origin.value === 'awards'
    ? { to: localePath('/awards'), label: t('nav.awards') }
    : { to: localePath('/projects'), label: t('nav.projects') },
)
const awards = computed(() => page.awards[locale.value])
const near = computed(() => pagerNeighbours(page, origin.value, remembered.value))

const link = (item: ProjectSummary | undefined, label: string): PagerLink | undefined =>
  item && {
    to: localePath(`/projects/${item.slug}`),
    title: item.title[locale.value],
    cover: item.cover,
    label,
  }
const previous = computed(() => link(near.value.previous, t('projects.previous')))
const next = computed(() => link(near.value.next, t('projects.next')))
</script>

<template>
  <ProjectArticle
    :project="project"
    :category="page.category"
    :awards="awards"
    :back-to="back.to"
    :back-label="back.label"
    :history-back="historyBack"
    :previous="previous"
    :next="next"
    @back="router.back()"
  />
</template>
