<script setup lang="ts">
import { siteContent } from '~/composables/useSiteContent'
import type { Slide } from '~/components/home/HomeSlideshow.vue'

const say = useLocalText()
const localePath = useLocalePath()

const { data } = await useAsyncData('home', async () => {
  const [home, projects] = await Promise.all([
    siteContent.file('pages/home'),
    siteContent.projects(),
  ])
  if (!home) return null
  const bySlug = new Map(projects.map((project) => [project.slug, project]))
  const { slides, ...about } = home
  return {
    about,
    slides: slides.map(({ image, project }) => {
      const shown = project ? bySlug.get(project) : undefined
      return {
        image,
        project: shown && {
          slug: shown.slug,
          title: shown.title,
          location: shown.location,
          year: shown.year,
        },
      }
    }),
  }
})

const { t } = useI18n()
await usePageSeo(() => ({ title: t('site.name'), description: t('seo.home') }))

const slides = computed<Slide[]>(() =>
  (data.value?.slides ?? []).map(({ image, project }) => ({
    image,
    link: project && {
      to: localePath(`/projects/${project.slug}`),
      title: say(project.title),
      place: [say(project.location), project.year].filter(Boolean).join(' · '),
    },
  })),
)
</script>

<template>
  <div v-if="data" class="home">
    <HomeSlideshow :slides="slides" about-id="about" />
    <HomeAbout id="about" :home="data.about" />
  </div>
</template>
