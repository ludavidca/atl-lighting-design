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

await usePageSeo(() => ({
  title: `${t('nav.projects')} · ${t('site.name')}`,
  description: t('seo.projects'),
}))

useHead({
  script: import.meta.server
    ? [
        {
          innerHTML: `if(${JSON.stringify(list.value.categories.map((item) => item.id))}.includes(new URLSearchParams(location.search).get('category')))document.documentElement.classList.add('choosing')`,
        },
      ]
    : [],
})

const hydrated = ref(import.meta.client && !nuxtApp.isHydrating)
onMounted(() => {
  hydrated.value = true
  document.documentElement.classList.remove('choosing')
})

const category = computed(() =>
  hydrated.value ? chosenCategory(route.query.category, list.value.categories) : null,
)
watch(category, (id) => (memory.value = id))

const shown = computed(() => gridOrder(list.value.projects, category.value))
const pending = ref<{ id: string | null } | null>(null)
const selected = computed(() => (pending.value ? pending.value.id : category.value))

const tiles = computed<Tile[]>(() =>
  shown.value.map((project) => ({
    slug: project.slug,
    to: localePath(`/projects/${project.slug}`),
    title: tileTitle(project.title[locale.value], locale.value),
    place: tilePlace([project.location[locale.value], project.year]),
    cover: project.cover,
  })),
)

const filters = computed<FilterItem[]>(() => [
  { id: null, name: t('projects.all'), to: localePath('/projects'), current: !selected.value },
  ...list.value.categories.map((item) => ({
    id: item.id,
    name: item.name[locale.value],
    to: localePath({ path: '/projects', query: { category: item.id } }),
    current: item.id === selected.value,
  })),
])

const page = useTemplateRef<HTMLElement>('page')
const buttonName = computed(() =>
  categoryButtonName(
    t('projects.categories'),
    filters.value.find((item) => item.current)?.name ?? '',
    locale.value,
  ),
)

let turn = 0
const stopTurns = router.beforeEach(() => {
  turn++
})
onBeforeUnmount(stopTurns)
async function choose(id: string | null) {
  const mine = ++turn
  pending.value = null
  if (id === category.value) return
  const choice = { id }
  pending.value = choice
  try {
    await swapTo(id, mine)
  } finally {
    if (pending.value === choice) pending.value = null
  }
}
async function swapTo(id: string | null, mine: number) {
  const here = router.currentRoute.value.path
  const change = () => {
    memory.value = id
    return router.replace({ query: id ? { ...route.query, category: id } : {} })
  }
  const grid = page.value?.querySelector<HTMLElement>('.grid')
  if (!grid || motionOff()) {
    await change()
    return
  }
  const next = gridOrder(list.value.projects, id).slice(0, FIRST_SCREEN)
  const sizes = tileSizes(next.length)
  await readyWithin(
    next.map((project, i) => preparePhoto(project.cover, TILE_SIZES[sizes[i] ?? 'small'])),
    READY_CAP,
  )
  if (mine !== turn || router.currentRoute.value.path !== here) return
  await dissolveGrid(grid, change)
}
</script>

<template>
  <div ref="page" class="projects" :class="{ ready: hydrated }">
    <PageTitle>{{ t('nav.projects') }}</PageTitle>
    <div v-if="list.categories.length > 1" class="filter-bar">
      <CategoryFilter
        :items="filters"
        :label="t('projects.categories')"
        :button-name="buttonName"
        @choose="choose"
      />
    </div>
    <ProjectGrid :tiles="tiles" />
  </div>
</template>

<style scoped>
.projects {
  margin-bottom: calc(-1 * var(--s5));
}

.filter-bar {
  position: sticky;
  top: var(--header-h);
  z-index: 20;
  display: flex;
  justify-content: flex-end;
  margin: calc(-1 * (var(--s3) + 37px)) 0 var(--s3);
  padding: 0 var(--pad);
  pointer-events: none;
  transition: top var(--change) var(--out);
}

.filter-bar > * {
  margin: 0 calc(-1 * var(--s3));
  padding: 0 var(--s3);
  background: var(--bg);
  pointer-events: auto;
}

:root:has(.site-header.gone) .filter-bar {
  top: 0;
  transition-timing-function: var(--soft);
}

:root:has(.site-header.gone :focus-visible) .filter-bar {
  top: var(--header-h);
}

@media (max-width: 860px) {
  .filter-bar {
    justify-content: flex-start;
    margin-top: calc(-1 * var(--s3));
  }
}

@media (max-width: 760px) {
  .filter-bar {
    margin: calc(-1 * var(--s2)) 0 var(--s2);
  }
}

@media (prefers-reduced-motion: reduce) {
  .filter-bar {
    transition: none;
  }
}
</style>
