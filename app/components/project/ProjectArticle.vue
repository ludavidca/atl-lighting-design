<script setup lang="ts">
import type { Project, Text } from '~~/shared/schema/content'
import type { AwardLine, PagerLink } from '~/composables/useProjects'
import type { Public } from '~/composables/usePublicContent'

const props = defineProps<{
  project: Pick<
    Public<Project>,
    'slug' | 'title' | 'location' | 'address' | 'year' | 'images' | 'description'
  >
  category: Text | undefined
  awards: AwardLine[]
  backTo: string
  backLabel?: string
  historyBack?: boolean
  previous: PagerLink | undefined
  next: PagerLink | undefined
}>()
const emit = defineEmits<{ back: [] }>()

let leaving = false
function goBack(event: MouseEvent, navigate: (event: MouseEvent) => unknown) {
  if (!props.historyBack || !plainClick(event)) return navigate(event)
  event.preventDefault()
  if (leaving) return
  leaving = true
  emit('back')
}

const { t, locale } = useI18n()
const title = computed(() => props.project.title[locale.value])
const body = computed(() => paragraphs(props.project.description?.[locale.value] ?? ''))
const missing = computed(() => chineseToCome(props.project.description, locale.value))
</script>

<template>
  <article class="project-page">
    <PageColumn>
      <NuxtLink v-slot="{ href, navigate }" :to="backTo" custom>
        <a class="back" :href="href ?? backTo" @click="goBack($event, navigate)">
          <i aria-hidden="true" />{{ backLabel ?? t('nav.projects') }}
        </a>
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
          <dd v-if="project.address">{{ project.address[locale] }}</dd>
        </div>
        <div v-if="project.year">
          <dt class="kicker">{{ t('projects.year') }}</dt>
          <dd>{{ project.year }}</dd>
        </div>
        <div v-if="category">
          <dt class="kicker">{{ t('projects.category') }}</dt>
          <dd>{{ category[locale] }}</dd>
        </div>
        <div v-if="awards.length" class="wide">
          <dt class="kicker">
            {{ awards.length === 1 ? t('projects.award') : t('projects.awards') }}
          </dt>
          <dd v-for="award in awards" :key="award.id" class="award">
            {{ award.shortlisted ? t('awards.shortlisted', { name: award.name }) : award.name
            }}<small>{{ award.note }}</small>
          </dd>
        </div>
      </template>
      <template v-if="body.length" #body>
        <p v-for="(text, i) in body" :key="i">{{ text }}</p>
      </template>
      <template v-else-if="missing" #body>
        <p class="missing">{{ t('projects.chineseToCome') }}</p>
      </template>
    </PageColumn>
    <PageColumn v-if="previous && next" class="pager">
      <ProjectPager :label="t('nav.projects')" :previous="previous" :next="next" />
    </PageColumn>
  </article>
</template>

<style scoped>
.project-page {
  padding-top: 72px;
}

.back {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 44px;
  color: var(--ink-3);
  font-size: var(--fs-small);
  transition: color 200ms var(--soft);
}

.back:hover {
  color: var(--hi);
}

.back:focus-visible {
  outline-offset: 4px;
}

.back i {
  width: 8px;
  height: 8px;
  border-bottom: 1.5px solid currentColor;
  border-left: 1.5px solid currentColor;
  transform: rotate(45deg);
}

h1 {
  margin-bottom: var(--s3);
  font-size: var(--fs-page);
  line-height: 1.15;
  text-wrap: pretty;
  overflow-wrap: anywhere;
}

.award {
  margin-bottom: var(--s3);
}

.award:last-child {
  margin-bottom: 0;
}

.project-page .body .missing {
  color: var(--ink-3);
  font-size: var(--fs-body);
  line-height: 1.8;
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

  h1 {
    margin-bottom: var(--s3);
    font-size: var(--fs-head);
  }

  .pager {
    margin-top: var(--s7);
  }
}
</style>
