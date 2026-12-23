<script setup lang="ts">
import type { NuxtError } from '#app'
import { LANGUAGE_TAGS, LOCALES } from '~~/shared/schema/locales'

const props = defineProps<{ error: NuxtError }>()
const { t, locale } = useI18n()
const localePath = useLocalePath()
const key = computed(() => (props.error.status === 404 ? 'error.notFound' : 'error.other'))
const other = computed(() => LOCALES.find((code) => code !== locale.value) ?? LOCALES[0])

useHead(
  {
    htmlAttrs: { lang: () => LANGUAGE_TAGS[locale.value] },
    title: () => `${t(key.value)} · ${t('site.name')}`,
    meta: [{ name: 'robots', content: 'noindex' }],
  },
  { tagPriority: 'high' },
)
</script>

<template>
  <NuxtLayout>
    <div class="error-page">
      <PageTitle>{{ t(key) }}</PageTitle>
      <p :lang="LANGUAGE_TAGS[other]">{{ t(`${key}Alt`) }}</p>
      <p class="home">
        <a :href="localePath('/')">{{ t('error.home') }}</a>
        <a :href="localePath('/', other)" :lang="LANGUAGE_TAGS[other]">{{ t('error.homeAlt') }}</a>
      </p>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.error-page > p {
  padding: 0 var(--pad);
  color: var(--ink-2);
  font-size: var(--fs-body);
}

.home {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--s4);
  margin-top: var(--s4);
}

.home a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: var(--ink);
  transition: color 0.2s var(--soft);
}

.home a:hover {
  color: var(--hi);
}
</style>
