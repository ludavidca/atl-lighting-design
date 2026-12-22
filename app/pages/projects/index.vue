<script setup lang="ts">
import type { FilterItem, Tile } from '~/composables/useProjects'

definePageMeta({
  middleware: (to) => {
    const remembered = useCategoryMemory().value
    if (remembered && to.query.category === undefined) {
      return navigateTo({ ...to, query: { ...to.query, category: remembered } }, { replace: true })
    }
  },
})

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const localePath = useLocalePath()
const nuxtApp = useNuxtApp()
const memory = useCategoryMemory()
const list = await useProjectList()

useHead({ title: () => `${t('nav.projects')} · ${t('site.name')}` })

const hydrated = ref(!nuxtApp.isHydrating)
onMounted(() => (hydrated.value = true))

const category = computed(() =>
  hydrated.value ? chosenCategory(route.query.category, list.value.categories) : null,
)
watch(category, (id) => (memory.value = id))

const shown = computed(() => inCategory(list.value.projects, category.value))

const tiles = computed<Tile[]>(() =>
  shown.value.map((project) => ({
    slug: project.slug,
    to: localePath(`/projects/${project.slug}`),
    title: project.title[locale.value],
    place: [project.location[locale.value], project.year].filter(Boolean).join(' · '),
    cover: project.cover,
  })),
)

const filters = computed<FilterItem[]>(() => [
  { id: null, name: t('projects.all'), to: localePath('/projects'), current: !category.value },
  ...list.value.categories.map((item) => ({
    id: item.id,
    name: item.name[locale.value],
    to: localePath({ path: '/projects', query: { category: item.id } }),
    current: item.id === category.value,
  })),
])

const page = useTemplateRef<HTMLElement>('page')

async function choose(id: string | null) {
  memory.value = id
  const change = () => router.replace({ query: id ? { ...route.query, category: id } : {} })
  const grid = page.value?.querySelector<HTMLElement>('.grid')
  if (!grid || motionOff()) {
    await change()
    return
  }
  const next = inCategory(list.value.projects, id).slice(0, FIRST_SCREEN)
  const sizes = tileSizes(next.length)
  await readyWithin(
    next.map((project, i) => preparePhoto(project.cover, TILE_SIZES[sizes[i] ?? 'small'])),
    READY_CAP,
  )
  await dissolveGrid(grid, change)
}
</script>

<template>
  <div ref="page" class="projects">
    <PageTitle class="head">
      {{ t('nav.projects') }}
      <template v-if="list.categories.length > 1" #aside>
        <CategoryFilter :items="filters" :label="t('projects.categories')" @choose="choose" />
      </template>
    </PageTitle>
    <ProjectGrid :tiles="tiles" />
  </div>
</template>

<style scoped>
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 var(--s6);
  padding-bottom: var(--s4);
}

@media (max-width: 860px) {
  .head {
    flex-direction: column;
    align-items: flex-start;
    gap: 0;
    padding-bottom: var(--s3);
  }
}
</style>
