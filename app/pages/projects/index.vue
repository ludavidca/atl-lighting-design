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
const carried = useCarriedPhoto()
if (carried.value.top !== 0) carried.value = { slug: null, top: 0 }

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
    title: tileTitle(project.title[locale.value], locale.value),
    place: tilePlace([project.location[locale.value], project.year]),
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

const buttonName = computed(() =>
  categoryButtonName(
    t('projects.categories'),
    filters.value.find((item) => item.current)?.name ?? '',
    locale.value,
  ),
)

function open(slug: string) {
  carried.value = { slug, top: Math.round(window.scrollY) }
}

let latest: ViewTransition | undefined

async function choose(id: string | null) {
  memory.value = id
  const change = () => router.replace({ query: id ? { ...route.query, category: id } : {} })
  if (
    !('startViewTransition' in document) ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    await change()
    return
  }
  const next = inCategory(list.value.projects, id).slice(0, FIRST_SCREEN)
  const sizes = tileSizes(next.length)
  await readyWithin(
    next.map((project, i) => preparePhoto(project.cover, TILE_SIZES[sizes[i] ?? 'small'])),
    READY_CAP,
  )
  const root = document.documentElement
  root.dataset.change = 'category'
  root.dataset.names = 'out'
  const transition = document.startViewTransition(async () => {
    root.dataset.names = 'in'
    await change()
    await nextTick()
  })
  latest = transition
  const done = () => {
    if (latest !== transition) return
    delete root.dataset.change
    delete root.dataset.names
  }
  transition.finished.then(done, done)
}
</script>

<template>
  <div class="projects">
    <PageTitle class="head">
      {{ t('nav.projects') }}
      <template v-if="list.categories.length > 1" #aside>
        <CategoryFilter
          :items="filters"
          :label="t('projects.categories')"
          :button-name="buttonName"
          @choose="choose"
        />
      </template>
    </PageTitle>
    <ProjectGrid :tiles="tiles" :carried="carried.slug" @open="open" />
  </div>
</template>

<style scoped>
.projects {
  margin-bottom: calc(-1 * var(--s5));
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 var(--s6);
  padding-bottom: var(--s3);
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
