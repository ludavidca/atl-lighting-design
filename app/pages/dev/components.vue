<script setup lang="ts">
import { LANGUAGE_TAGS, LOCALES, type Locale } from '~~/shared/schema/locales'
import { SITE_SECTIONS, type NavItem } from '~/composables/useSiteNav'
import bridge from '~/assets/images/dev/bridge.jpg'
import hall from '~/assets/images/dev/hall.jpg'

const { t, locale } = useI18n()
const route = useRoute()
const localePath = useLocalePath()
const switchLocalePath = useSwitchLocalePath()
const other = computed<Locale>(() => LOCALES.find((code) => code !== locale.value) ?? LOCALES[0])

const items = computed<NavItem[]>(() =>
  SITE_SECTIONS.map((section) => ({
    section,
    path: `${localePath('/dev/components')}#${section}`,
    current: section === 'projects',
  })),
)

const headers = computed(
  () =>
    [
      { title: t('dev.header'), tone: 'page', shade: 'clear', photo: undefined },
      { title: t('dev.headerPhoto'), tone: 'photo', shade: 'clear', photo: bridge },
      { title: t('dev.headerOver'), tone: 'page', shade: 'over', photo: hall },
    ] as const,
)

const colours = [
  '--bg',
  '--surface',
  '--line',
  '--ink',
  '--ink-2',
  '--ink-3',
  '--hi',
  '--red',
  '--selection',
]
const sizes = ['--fs-page', '--fs-head', '--fs-name', '--fs-lead', '--fs-body', '--fs-small']
</script>

<template>
  <div class="dev">
    <PageTitle>{{ t('dev.title') }}</PageTitle>

    <section v-for="(demo, index) in headers" :key="index" class="block">
      <h2 class="kicker">{{ demo.title }}</h2>
      <div class="frame">
        <img v-if="demo.photo" class="backdrop" :src="demo.photo" alt="" decoding="sync" />
        <SiteHeader
          :path="route.fullPath"
          :items="items"
          :home-path="localePath('/')"
          :switch-path="switchLocalePath(other)"
          :target-lang="LANGUAGE_TAGS[other]"
          :tone="demo.tone"
          visibility="shown"
          :shade="demo.shade"
        >
          <template #search>
            <span class="slot-mark">{{ t('dev.searchSlot') }}</span>
          </template>
        </SiteHeader>
      </div>
    </section>

    <section class="block">
      <h2 class="kicker">{{ t('dev.language') }}</h2>
      <div class="row">
        <LanguageSwitch :to="switchLocalePath(other)" :target-lang="LANGUAGE_TAGS[other]" />
      </div>
    </section>

    <section class="block">
      <h2 class="kicker">{{ t('dev.footer') }}</h2>
      <SiteFooter
        :owner="t('site.owner', { year: new Date().getFullYear() })"
        :places="t('site.places')"
      />
    </section>

    <section class="block">
      <h2 class="kicker">{{ t('dev.column') }}</h2>
      <PageColumn>
        <h3 class="sample-title">{{ t('dev.sample.title') }}</h3>
        <img class="sample-photo" :src="hall" alt="" decoding="sync" />
        <template #facts>
          <div>
            <dt class="kicker">{{ t('dev.sample.location') }}</dt>
            <dd>{{ t('dev.sample.locationValue') }}</dd>
          </div>
          <div>
            <dt class="kicker">{{ t('dev.sample.year') }}</dt>
            <dd>{{ 2017 }}</dd>
          </div>
          <div class="wide">
            <dt class="kicker">{{ t('dev.sample.category') }}</dt>
            <dd>{{ t('dev.sample.categoryValue') }}</dd>
          </div>
        </template>
        <template #body>
          <p>{{ t('dev.sample.lead') }}</p>
          <p>{{ t('dev.sample.text') }}</p>
        </template>
      </PageColumn>
    </section>

    <section class="block">
      <h2 class="kicker">{{ t('dev.article') }}</h2>
      <PageColumn measure="article">
        <img class="sample-photo" :src="bridge" alt="" decoding="sync" />
        <template #body>
          <p>{{ t('dev.sample.lead') }}</p>
          <p>{{ t('dev.sample.text') }}</p>
        </template>
      </PageColumn>
    </section>

    <section class="block inset">
      <h2 class="kicker">{{ t('dev.colours') }}</h2>
      <ul class="swatches">
        <li v-for="name in colours" :key="name">
          <span class="swatch" :style="{ background: `var(${name})` }" />
          <code>{{ name }}</code>
        </li>
      </ul>
    </section>

    <section class="block inset">
      <h2 class="kicker">{{ t('dev.type') }}</h2>
      <p class="type" :style="{ fontSize: `var(${sizes[0]})` }">{{ t('dev.typeSamples.page') }}</p>
      <p class="type" :style="{ fontSize: `var(${sizes[1]})` }">{{ t('dev.typeSamples.head') }}</p>
      <p class="type" :style="{ fontSize: `var(${sizes[2]})` }">{{ t('dev.typeSamples.name') }}</p>
      <p :style="{ fontSize: `var(${sizes[3]})` }">{{ t('dev.typeSamples.body') }}</p>
      <p>{{ t('dev.typeSamples.body') }}</p>
      <p class="kicker">{{ t('dev.typeSamples.label') }}</p>
    </section>

    <section class="block inset">
      <h2 class="kicker">{{ t('dev.favicon') }}</h2>
      <div class="row">
        <img src="/favicon.png" alt="" width="16" height="16" />
        <img src="/favicon.png" alt="" width="32" height="32" />
        <img src="/favicon.png" alt="" width="64" height="64" />
      </div>
    </section>

    <section class="block inset">
      <h2 class="kicker">{{ t('dev.reveal') }}</h2>
      <NuxtLink class="link" :to="localePath('/dev/reveal')">{{ t('dev.revealLink') }}</NuxtLink>
    </section>

    <section class="block inset">
      <h2 class="kicker">{{ t('dev.gallery') }}</h2>
      <NuxtLink class="gallery-link" :to="localePath('/dev/gallery')">{{
        t('dev.galleryLink')
      }}</NuxtLink>
    </section>
  </div>
</template>

<style scoped>
.block {
  margin-top: var(--s7);
}

.block > .kicker {
  margin: 0 var(--pad) var(--s3);
  font-family: var(--f-text);
}

.frame {
  position: relative;
  height: 220px;
  overflow: hidden;
  transform: translateZ(0);
  background: var(--surface);
}

.backdrop {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.slot-mark {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 var(--s2);
  outline: 1px dashed var(--ink-3);
  color: var(--ink-3);
}

.row {
  display: flex;
  align-items: center;
  gap: var(--s4);
  padding: 0 var(--pad);
}

.sample-title {
  margin-bottom: var(--s3);
  font-size: var(--fs-page);
}

.sample-photo {
  display: block;
  width: 100%;
  aspect-ratio: 3 / 2;
  object-fit: cover;
}

.inset {
  padding: 0 var(--pad);
}

.inset > .kicker {
  margin-right: 0;
  margin-left: 0;
}

.swatches {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s4);
  margin: 0;
  padding: 0;
  list-style: none;
}

.swatches li {
  display: flex;
  flex-direction: column;
  gap: var(--s2);
  font-size: var(--fs-small);
}

.swatch {
  width: 96px;
  height: 64px;
  border: 1px solid var(--line);
}

.type {
  font-family: var(--f-display);
  line-height: 1.3;
}

.inset p + p {
  margin-top: var(--s3);
}

.link,
.gallery-link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  text-decoration: underline;
  text-underline-offset: 4px;
}
</style>
