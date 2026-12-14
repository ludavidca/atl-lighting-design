<script setup lang="ts">
import bridge from '~/assets/images/dev/bridge.jpg'
import hall from '~/assets/images/dev/hall.jpg'

const { t } = useI18n()
const localePath = useLocalePath()
const root = useTemplateRef<HTMLElement>('root')
useReveal(root)

const entries = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ n, photo: n % 2 ? hall : bridge }))
</script>

<template>
  <div ref="root">
    <PageTitle>{{ t('dev.reveal') }}</PageTitle>
    <ul class="entries">
      <li v-for="entry in entries" :key="entry.n" class="entry" data-reveal>
        <img :src="entry.photo" alt="" data-photo />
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

.entry img {
  display: block;
  width: 100%;
  aspect-ratio: 3 / 2;
  object-fit: cover;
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
