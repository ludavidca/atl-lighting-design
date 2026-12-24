<script setup lang="ts">
import type { NuxtError } from '#app'
import { LANGUAGE_TAGS } from '~~/shared/schema/locales'

const props = defineProps<{ error: NuxtError }>()
const { t, locale } = useI18n()
const localePath = useLocalePath()
const missing = computed(() => props.error.status === 404)
const heading = computed(() => (missing.value ? t('error.notFound') : t('error.other')))

useHead(
  {
    htmlAttrs: { lang: () => LANGUAGE_TAGS[locale.value] },
    title: () => `${heading.value} · ${t('site.name')}`,
    meta: [{ name: 'robots', content: 'noindex' }],
  },
  { tagPriority: 'high' },
)
</script>

<template>
  <NuxtLayout>
    <div class="error-page">
      <PageTitle>{{ heading }}</PageTitle>
      <div class="words">
        <p>{{ missing ? t('error.notFoundBody') : t('error.otherBody') }}</p>
        <NuxtLink :to="localePath('/')">{{ t('error.home') }}</NuxtLink>
      </div>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.words {
  padding: 0 var(--pad);
  color: var(--ink-2);
}

.words a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  margin-top: var(--s3);
  color: var(--red);
  transition: color 0.2s var(--soft);
}

@media (hover: hover) {
  .words a:hover {
    color: var(--hi);
  }
}
</style>
