<script setup lang="ts">
import fixture from '~~/tests/fixtures/gallery/photos.json'
import { image as imageRules } from '~~/shared/schema/content'

const { t } = useI18n()
const photos = (list: unknown[]) => list.map((item) => imageRules.parse(item))
const project = photos(fixture.project)
const single = photos(fixture.single)
const news = photos(fixture.news)
const tiles = photos(fixture.tiles)
const [destination] = photos(fixture.destination)
const tileSizes = '(max-width: 760px) 100vw, 33vw'
</script>

<template>
  <div class="gallery-page">
    <div class="column">
      <h1>{{ t('dev.sample.title') }}</h1>
      <MediaViewer
        class="main"
        :photos="project"
        :title="t('dev.sample.title')"
        full-screen
        priority
      />
    </div>

    <section class="column block single">
      <h2 class="kicker">{{ t('dev.gallerySingle') }}</h2>
      <MediaViewer :photos="single" :title="t('dev.gallerySingle')" full-screen />
    </section>

    <section class="column block news">
      <h2 class="kicker">{{ t('dev.galleryNews') }}</h2>
      <MediaViewer :photos="news" :title="t('dev.galleryNews')" />
    </section>

    <section class="block">
      <h2 class="kicker inset">{{ t('dev.galleryTiles') }}</h2>
      <ul class="tiles">
        <li
          v-for="(photo, n) in tiles"
          :key="photo.id"
          class="tile"
          @pointerenter="preparePhoto(destination!, '100vw').catch(() => undefined)"
        >
          <AppImage :image="photo" :alt="t('dev.galleryTile', { n: n + 1 })" :sizes="tileSizes" />
          <p>{{ t('dev.galleryTile', { n: n + 1 }) }}</p>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.gallery-page {
  --col: max(680px, min(1120px, calc((100vh - 320px) * 1.5)));

  padding-top: 80px;
}

.column {
  width: 100%;
  max-width: calc(var(--col) + var(--pad) * 2);
  margin: 0 auto;
  padding: 0 var(--pad);
}

.column h1 {
  padding-bottom: var(--s3);
  font-size: var(--fs-page);
}

.block {
  margin-top: var(--s7);
}

.block .kicker {
  margin-bottom: var(--s3);
}

.inset {
  padding: 0 var(--pad);
}

.tiles {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--s3);
  margin: 0;
  padding: 0 var(--pad);
  list-style: none;
}

.tile p {
  margin-top: var(--s2);
  font-size: var(--fs-small);
}

@media (max-width: 760px) {
  .gallery-page {
    padding-top: var(--s7);
  }

  .column h1 {
    font-size: var(--fs-head);
  }

  .tiles {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-height: 500px) {
  .gallery-page {
    --col: calc((100svh - 96px) * 1.5);
  }
}
</style>
