<script setup lang="ts">
import { siteContent } from '~/composables/useSiteContent'
import type { Slide } from '~/components/home/HomeSlideshow.vue'

const say = useLocalText()
const localePath = useLocalePath()
const router = useRouter()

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

const slides = computed<Slide[]>(() =>
  (data.value?.slides ?? []).map(({ image, project }) => {
    const to = project && localePath(`/projects/${project.slug}`)
    const exists = !!to && router.resolve(to).matched.length > 0
    return {
      image,
      link:
        project && exists
          ? {
              to,
              title: say(project.title),
              place: [say(project.location), project.year].filter(Boolean).join(' · '),
            }
          : undefined,
    }
  }),
)
</script>

<template>
  <div v-if="data" class="home">
    <HomeSlideshow :slides="slides" about-id="about" />
    <HomeAbout id="about" :home="data.about" />
  </div>
</template>
