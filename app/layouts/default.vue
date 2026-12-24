<script setup lang="ts">
import { LANGUAGE_TAGS, LOCALES, type Locale } from '~~/shared/schema/locales'
import { pathWithoutLocale } from '~/composables/useSiteNav'

const { t, locale } = useI18n()
const route = useRoute()
const localePath = useLocalePath()
const switchLocalePath = useSwitchLocalePath()
const items = useSiteNav()
const header = useHeaderScroll()
const {
  open: searching,
  show,
  hide,
  query,
  status,
  groups,
  note,
  count,
  browse,
  previews,
  choose,
} = useSearch()
usePageChange()
const year = useState('build-year', () => new Date().getFullYear())
onMounted(() => {
  year.value = new Date().getFullYear()
})

const other = computed<Locale>(() => LOCALES.find((code) => code !== locale.value) ?? LOCALES[0])
useHead({
  title: () => t('site.name'),
  htmlAttrs: {
    'data-header': () => header.value.visibility,
    'data-header-shade': () => header.value.shade,
  },
})

const FIRST_PHOTO_CAP = 2000
const waiting = ref(true)
onMounted(async () => {
  const photo = document.querySelector<HTMLImageElement>('#main img')
  if (photo && !(photo.complete && photo.naturalWidth))
    await Promise.race([
      photo.decode().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, FIRST_PHOTO_CAP)),
    ])
  waiting.value = false
})

const tone = computed(() => (pathWithoutLocale(route.path) === '/' ? 'photo' : 'page'))
</script>

<template>
  <div class="site" :class="{ waiting }">
    <a class="skip" href="#main">{{ t('nav.skip') }}</a>
    <SiteHeader
      :path="route.fullPath"
      :items="items"
      :home-path="localePath('/')"
      :switch-path="switchLocalePath(other) || localePath('/', other)"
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
          :count="count"
          :browse="browse"
          :previews="previews"
          @open="show"
          @close="hide"
          @choose="choose"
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
  transition: opacity 0.3s;
}

:root:has(.search-layer[open]) .site > :deep(.site-header) {
  view-transition-name: none;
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
