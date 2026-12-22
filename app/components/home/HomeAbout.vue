<script setup lang="ts">
import type { Home } from '~~/shared/schema/content'

defineProps<{ home: Omit<Home, 'slides'> }>()

const { t, locale } = useI18n()
const say = useLocalText()
const root = useTemplateRef<HTMLElement>('root')
useCompanyScenes(root)
</script>

<template>
  <div ref="root" class="about">
    <section class="company">
      <h1>{{ t('home.company') }}</h1>
      <div class="intro">
        <p v-for="(paragraph, n) in home.about" :key="n">{{ say(paragraph) }}</p>
      </div>
    </section>

    <div
      v-if="home.photo"
      class="band-frame"
      :style="{ '--band-ratio': `${home.photo.width} / ${home.photo.height}` }"
    >
      <AppImage class="band" :image="home.photo" :alt="t('home.company')" sizes="100vw" fill />
      <AppImage
        class="band-lamps"
        :image="home.photo"
        alt=""
        sizes="100vw"
        fill
        aria-hidden="true"
      />
    </div>

    <section v-if="home.values.length" class="values">
      <h2>{{ t('home.values') }}</h2>
      <div class="split">
        <ValuesArt />
        <ul>
          <li v-for="(value, n) in home.values" :key="n">
            <h3>{{ say(value.title) }}</h3>
            <p>{{ say(value.body) }}</p>
          </li>
        </ul>
      </div>
    </section>

    <section class="designers">
      <h2>{{ t('home.designers') }}</h2>
      <div class="split" :class="{ alone: !home.designer.photo }">
        <figure v-if="home.designer.photo">
          <AppImage
            :image="home.designer.photo"
            :alt="home.designer.caption ? say(home.designer.caption) : say(home.designer.name)"
            sizes="(max-width: 760px) 100vw, 66vw"
          />
          <figcaption v-if="home.designer.caption">{{ say(home.designer.caption) }}</figcaption>
        </figure>
        <div class="lead">
          <p v-if="locale === 'en'" class="kicker">{{ t('home.ledBy') }}</p>
          <h3>{{ say(home.designer.name) }}</h3>
          <p v-if="home.designer.role" class="kicker role">{{ say(home.designer.role) }}</p>
          <p class="bio">{{ say(home.designer.bio) }}</p>
        </div>
      </div>
    </section>

    <dl v-if="home.figures.length" class="figures">
      <div v-for="(figure, n) in home.figures" :key="n">
        <dt class="kicker">{{ say(figure.label) }}</dt>
        <dd>{{ figure.value }}</dd>
      </div>
    </dl>
  </div>
</template>

<style scoped>
.about {
  padding-top: var(--s8);
}

.company,
.values,
.designers,
.figures {
  width: min(1344px, 100% - 2 * var(--pad));
  margin-inline: auto;
}

h1 {
  font-size: var(--fs-page);
}

h2 {
  margin-bottom: var(--s5);
  font-size: var(--fs-head);
}

.company {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
  column-gap: var(--s7);
  align-items: start;
}

.intro {
  display: flex;
  flex-direction: column;
  gap: 1em;
  max-width: 62ch;
  color: var(--ink);
  font-size: var(--fs-lead);
}

.band-frame {
  position: relative;
  height: min(86vh, 63.1vw);
  margin-top: var(--s7);
}

.band-lamps {
  position: absolute;
  inset: 0;
  filter: brightness(0.55) contrast(1.9) saturate(1.1);
  pointer-events: none;
}

.values,
.designers {
  padding-top: var(--s8);
}

.split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: var(--s7);
  align-items: center;
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  position: relative;
  padding: var(--s5) 0;
}

li::before,
.figures::before {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  height: 1px;
  background: var(--line);
  transform-origin: 0 50%;
  pointer-events: none;
}

.figures::before {
  transform-origin: 50% 50%;
}

li h3 {
  margin-bottom: var(--s2);
  font-size: var(--fs-name);
}

li p {
  max-width: 62ch;
  color: var(--ink-2);
}

.bio {
  color: var(--ink-2);
  font-size: var(--fs-small);
}

.designers .split {
  grid-template-columns: minmax(0, 2.2fr) minmax(0, 1fr);
  align-items: start;
}

.designers .split.alone {
  grid-template-columns: minmax(0, 1fr);
}

figure {
  margin: 0;
}

figcaption {
  margin-top: var(--s3);
  color: var(--ink-3);
  font-size: 13px;
}

.lead h3 {
  margin-top: var(--s2);
  font-size: var(--fs-head);
}

.role {
  margin: var(--s2) 0 var(--s4);
}

.figures {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
  gap: var(--s3);
  position: relative;
  margin-block: var(--s8) 0;
  padding-top: var(--s6);
  text-align: center;
}

.figures > div {
  display: flex;
  flex-direction: column-reverse;
}

.figures dd {
  margin: 0;
  color: var(--red);
  font-family: var(--f-display);
  font-size: var(--fs-figure);
  line-height: 1.1;
}

@media (max-width: 760px) {
  .about {
    padding-top: var(--s7);
  }

  .company,
  .split,
  .designers .split {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--s5);
  }

  .intro {
    font-size: var(--fs-body);
  }

  .band-frame {
    height: auto;
    aspect-ratio: var(--band-ratio);
    margin: var(--s5) var(--pad) 0;
  }

  .values,
  .designers {
    padding-top: var(--s7);
  }

  h2 {
    margin-bottom: var(--s5);
  }

  .figures dd {
    font-size: 36px;
  }
}
</style>
