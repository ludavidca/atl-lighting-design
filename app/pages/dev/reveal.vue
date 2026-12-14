<script setup lang="ts">
import fixture from '~~/tests/fixtures/gallery/photos.json'
import { image as imageRules } from '~~/shared/schema/content'

const { t } = useI18n()
const localePath = useLocalePath()
const root = useTemplateRef<HTMLElement>('root')
useReveal(root)

const entries = fixture.tiles
  .slice(0, 8)
  .map((item, n) => ({ n: n + 1, photo: imageRules.parse(item) }))
</script>

<template>
  <div ref="root" data-reveal-root>
    <PageTitle>{{ t('dev.reveal') }}</PageTitle>
    <ul class="entries">
      <li v-for="entry in entries" :key="entry.n" class="entry" data-reveal>
        <AppImage
          :image="entry.photo"
          alt=""
          sizes="(max-width: 760px) 100vw, 33vw"
          data-reveal-photo
          data-photo
        />
        <div>
          <h2>{{ t('dev.sample.entry', { n: entry.n }) }}</h2>
          <p class="kicker">{{ t('dev.sample.entryNote') }}</p>
        </div>
      </li>
    </ul>
    <NuxtLink class="link" :to="localePath('/dev/components')">{{ t('dev.back') }}</NuxtLink>
  </div>
</template>

<style scoped>
.entries {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: var(--s6) var(--s4);
  margin: var(--s4) 0 0;
  padding: 0 var(--pad);
  list-style: none;
}

.entry h2 {
  margin-top: var(--s3);
  font-size: var(--fs-name);
}

.link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  margin: var(--s6) var(--pad) 0;
  text-decoration: underline;
  text-underline-offset: 4px;
}
</style>
