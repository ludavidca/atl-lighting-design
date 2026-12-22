<script setup lang="ts">
import { LANGUAGE_TAGS } from '~~/shared/schema/locales'
import { photoSources, PHOTO_SOURCES } from '~/composables/photos'
import type { PagerLink, ProjectSummary, Tile } from '~/composables/useProjects'
import { previewList, previewProject, previewSources, type PreviewInput } from '../../logic/preview'
import { PREVIEW_KEY, readPreview } from '../../services/editor'

definePageMeta({ i18n: false, layout: false })
useHead({ meta: [{ name: 'robots', content: 'noindex' }] })

const input = shallowRef<PreviewInput | null>(null)
const { t, locale, loadLocaleMessages } = useI18n()

onMounted(() => {
  input.value = readPreview()
  addEventListener('storage', (event: StorageEvent) => {
    if (event.key === PREVIEW_KEY) input.value = readPreview()
  })
})

watch(
  () => input.value?.lang,
  async (lang) => {
    if (!lang) return
    await loadLocaleMessages(lang)
    locale.value = lang
  },
)

const sources = computed(() => previewSources(input.value?.photos ?? {}, photoSources))
provide(PHOTO_SOURCES, (image) => sources.value(image))

const here = '/admin/preview'
const items = useSiteNav()
const header = useHeaderScroll()
const place = (project: ProjectSummary) =>
  [project.location[locale.value], project.year].filter(Boolean).join(' · ')

const tiles = computed<Tile[]>(() =>
  previewList(input.value?.files ?? {}).map((project) => ({
    slug: project.slug,
    to: here,
    title: project.title[locale.value],
    place: place(project),
    cover: project.cover,
  })),
)

const page = computed(() => {
  const shown = input.value?.page
  return shown?.kind === 'project' ? previewProject(input.value?.files ?? {}, shown.slug) : null
})

const link = (item: ProjectSummary | undefined, label: string): PagerLink | undefined =>
  item && { to: here, title: item.title[locale.value], cover: item.cover, label }
</script>

<template>
  <div>
    <div inert>
      <SiteHeader
        :path="here"
        :items="items"
        :home-path="here"
        :switch-path="here"
        :target-lang="LANGUAGE_TAGS[locale === 'cn' ? 'en' : 'cn']"
        tone="page"
        :visibility="header.visibility"
        :shade="header.shade"
      />
    </div>
    <ProjectArticle
      v-if="page"
      :key="page.project.slug"
      :project="page.project"
      :category="page.category"
      :awards="page.awards[locale]"
      :back-to="here"
      :previous="link(page.previous, t('projects.previous'))"
      :next="link(page.next, t('projects.next'))"
    />
    <div v-else-if="input" class="preview-projects">
      <PageTitle class="head">{{ t('nav.projects') }}</PageTitle>
      <ProjectGrid :tiles="tiles" :carried="null" />
    </div>
  </div>
</template>

<style scoped>
.preview-projects {
  padding-top: 80px;
}

.head {
  padding-bottom: var(--s4);
}
</style>
