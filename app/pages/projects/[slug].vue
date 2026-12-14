<script setup lang="ts">
import '~/components/project/project-transitions.css'
import type { PagerLink } from '~/components/project/ProjectPager.vue'
import type { ProjectSummary } from '~/composables/useProjects'

const { t, locale } = useI18n()
const route = useRoute()
const localePath = useLocalePath()
const data = await useProject(String(route.params.slug))
const carried = useCarriedPhoto()
if (carried.value.slug !== route.params.slug) carried.value = { slug: null, top: 0 }

if (!data.value) throw createError({ statusCode: 404, statusMessage: 'Not found', fatal: true })
const page = computed(() => data.value!)
const project = computed(() => page.value.project)
const title = computed(() => project.value.title[locale.value])

useHead({ title: () => `${title.value} · ${t('site.name')}` })

const paragraphs = computed(
  () =>
    project.value.description?.[locale.value]
      .split(/\n\s*\n/)
      .map((text) => text.trim())
      .filter(Boolean) ?? [],
)
const awards = computed(() => projectAwards(page.value.awards, project.value.slug, locale.value))

const link = (item: ProjectSummary | undefined, label: string): PagerLink | undefined =>
  item && {
    to: localePath(`/projects/${item.slug}`),
    title: item.title[locale.value],
    cover: item.cover,
    label,
  }
const previous = computed(() => link(page.value.previous, t('projects.previous')))
const next = computed(() => link(page.value.next, t('projects.next')))
</script>

<template>
  <article class="project-page">
    <PageColumn>
      <NuxtLink class="back" :to="localePath('/projects')">
        <i aria-hidden="true" />{{ t('nav.projects') }}
      </NuxtLink>
      <h1>{{ title }}</h1>
      <MediaViewer
        :key="project.slug"
        class="viewer"
        :photos="project.images"
        :title="title"
        full-screen
        priority
      />
      <template #facts>
        <div>
          <dt class="kicker">{{ t('projects.location') }}</dt>
          <dd>{{ project.location[locale] }}</dd>
        </div>
        <div v-if="project.year">
          <dt class="kicker">{{ t('projects.year') }}</dt>
          <dd>{{ project.year }}</dd>
        </div>
        <div v-if="page.category">
          <dt class="kicker">{{ t('projects.category') }}</dt>
          <dd>{{ page.category[locale] }}</dd>
        </div>
        <div v-if="awards.length" class="wide">
          <dt class="kicker">{{ t('projects.awards') }}</dt>
          <dd v-for="award in awards" :key="award.id" class="award">
            {{ award.name }}<small>{{ award.note }}</small>
          </dd>
        </div>
      </template>
      <template v-if="paragraphs.length" #body>
        <p v-for="(text, i) in paragraphs" :key="i">{{ text }}</p>
      </template>
    </PageColumn>
    <PageColumn v-if="previous && next" class="pager">
      <ProjectPager :label="t('nav.projects')" :previous="previous" :next="next" />
    </PageColumn>
  </article>
</template>

<style scoped>
.project-page {
  padding-top: 80px;
}

.back {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  margin-bottom: var(--s3);
  color: var(--ink-3);
  font-size: var(--fs-small);
  transition: color 200ms var(--soft);
}

.back:hover {
  color: var(--hi);
}

.back i {
  width: 8px;
  height: 8px;
  border-bottom: 1.5px solid currentColor;
  border-left: 1.5px solid currentColor;
  transform: rotate(45deg);
}

h1 {
  margin-bottom: var(--s4);
  font-size: var(--fs-page);
  line-height: 1.15;
  overflow-wrap: anywhere;
}

.viewer :deep(.frame) {
  view-transition-name: project-photo;
}

.award {
  margin-bottom: var(--s3);
}

.award small {
  display: block;
  margin-top: 2px;
  color: var(--ink-3);
  font-size: var(--fs-small);
  font-variant-numeric: tabular-nums;
}

.pager {
  margin-top: var(--s6);
}

@media (max-width: 760px) {
  .project-page {
    padding-top: var(--s7);
  }

  .back {
    margin-bottom: 12px;
  }

  h1 {
    margin-bottom: var(--s3);
    font-size: var(--fs-head);
  }

  .pager {
    margin-top: var(--s7);
  }
}
</style>
