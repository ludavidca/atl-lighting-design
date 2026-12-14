<script setup lang="ts">
import { LANGUAGE_TAGS, LOCALES, type Locale } from '~~/shared/schema/locales'
import { pathWithoutLocale } from '~/composables/useSiteNav'

const { t, locale } = useI18n()
const route = useRoute()
const localePath = useLocalePath()
const switchLocalePath = useSwitchLocalePath()
const items = useSiteNav()
const header = useHeaderScroll()
const year = useState('build-year', () => new Date().getFullYear())
const { open: searching, query, status, groups, note, browse } = useSearch()
usePageChange()

const other = computed<Locale>(() => LOCALES.find((code) => code !== locale.value) ?? LOCALES[0])
useHead({ title: () => t('site.name') })

const tone = computed(() => (pathWithoutLocale(route.path) === '/' ? 'photo' : 'page'))
</script>

<template>
  <div class="site">
    <a class="skip" href="#main">{{ t('nav.skip') }}</a>
    <SiteHeader
      :path="route.fullPath"
      :items="items"
      :home-path="localePath('/')"
      :switch-path="switchLocalePath(other)"
      :target-lang="LANGUAGE_TAGS[other]"
      :tone="tone"
      :visibility="header.visibility"
      :shade="header.shade"
    >
      <template #search>
        <SearchLayer
          v-model:query="query"
          :open="searching"
          :status="status"
          :groups="groups"
          :note="note"
          :browse="browse"
          @open="searching = true"
          @close="searching = false"
        />
      </template>
    </SiteHeader>
    <main id="main" class="site-main" tabindex="-1">
      <slot />
    </main>
    <SiteFooter :owner="t('site.owner', { year })" :places="t('site.places')" />
  </div>
</template>

<style scoped>
.site {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  overflow-x: clip;
}

.site > :deep(.site-header) {
  view-transition-name: site-header;
}

.site-main {
  flex: 1;
  padding-bottom: var(--s5);
  outline: none;
}

.skip {
  position: fixed;
  top: var(--s2);
  left: var(--s2);
  z-index: 50;
  padding: var(--s2) var(--s3);
  background: var(--bg);
  transform: translateY(-200%);
}

.skip:focus {
  transform: none;
}
</style>
