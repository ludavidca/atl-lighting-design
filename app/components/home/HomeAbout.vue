<script setup lang="ts">
import type { Home } from '~~/shared/schema/content'

const props = defineProps<{ home: Omit<Home, 'slides'> }>()

const { t, locale } = useI18n()
const positions = computed(() =>
  locale.value === 'cn' ? (props.home.designer.positions?.cn ?? []) : [],
)
const say = useLocalText()
const root = useTemplateRef<HTMLElement>('root')
useArrivals(root)
const intro = computed(() => props.home.about.flatMap((item) => paragraphs(say(item))))
</script>

<template>
  <div ref="root" class="about">
    <section class="company">
      <h1 data-arrive="rise">{{ t('home.company') }}</h1>
      <div class="intro">
        <p
          v-for="(paragraph, n) in intro"
          :key="n"
          data-arrive="rise"
          :data-arrive-delay="(n + 1) * 90"
        >
          {{ paragraph }}
        </p>
      </div>
    </section>

    <div
      v-if="home.photo"
      class="band-frame"
      data-arrive="lamps"
      :style="{ '--band-ratio': `${home.photo.width} / ${home.photo.height}` }"
    >
      <AppImage class="band" :image="home.photo" :alt="t('home.company')" sizes="100vw" fill />
    </div>

    <section v-if="home.values.length" class="values">
      <h2 data-arrive="rise">{{ t('home.values') }}</h2>
      <div class="split">
        <ValuesArt data-arrive="shades" data-arrive-line="0.85" />
        <ul>
          <li
            v-for="(value, n) in home.values"
            :key="n"
            data-arrive="rule"
            data-arrive-stagger="150"
          >
            <h3>{{ say(value.title) }}</h3>
            <p>{{ say(value.body) }}</p>
          </li>
        </ul>
      </div>
    </section>

    <section class="designers">
      <h2 data-arrive="rise">{{ t('home.designers') }}</h2>
      <div class="split" :class="{ alone: !home.designer.photo }">
        <figure v-if="home.designer.photo">
          <div class="frame" data-arrive="dim" data-arrive-line="0.9">
            <AppImage
              :image="home.designer.photo"
              :alt="t('home.designers')"
              sizes="(max-width: 760px) 100vw, 1000px"
              fill
            />
          </div>
          <figcaption v-if="home.designer.caption">{{ say(home.designer.caption) }}</figcaption>
        </figure>
        <div class="lead">
          <p v-if="locale === 'en'" class="kicker" data-arrive="rise" data-arrive-stagger="80">
            {{ t('home.ledBy') }}
          </p>
          <h3 data-arrive="rise" data-arrive-stagger="80">{{ say(home.designer.name) }}</h3>
          <p
            v-if="home.designer.role"
            class="kicker role"
            data-arrive="rise"
            data-arrive-stagger="80"
          >
            {{ say(home.designer.role) }}
          </p>
          <p
            v-for="(line, n) in home.designer.bio[locale]"
            :key="n"
            class="bio"
            data-arrive="rise"
            data-arrive-stagger="80"
          >
            {{ line }}
          </p>
        </div>
      </div>
      <div v-if="positions.length" class="positions">
        <h3 class="kicker">{{ t('home.positions') }}</h3>
        <ul>
          <li v-for="(position, n) in positions" :key="n">
            <span>{{ position.organisation }}</span>
            <span class="title">{{ position.title }}</span>
          </li>
        </ul>
      </div>
    </section>

    <dl v-if="home.figures.length" class="figures" data-arrive="figures">
      <div v-for="(figure, n) in home.figures" :key="n">
        <dt>
          <span class="kicker">{{ say(figure.label) }}</span>
        </dt>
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
  width: calc(100% - 2 * var(--pad));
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

:lang(zh-Hans) .intro p:last-child:not(:first-child) {
  margin-top: calc(var(--s4) - 1em);
  color: var(--ink-2);
  font-size: var(--fs-body);
}

.band-frame {
  position: relative;
  height: min(86vh, 63.1vw);
  margin-top: var(--s7);
}

.values,
.designers {
  padding-top: var(--s7);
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

.designers .split {
  grid-template-columns: minmax(0, 1000px) minmax(300px, 1fr);
  align-items: start;
}

.frame {
  position: relative;
  aspect-ratio: 1000 / 405;
  filter: grayscale(1) brightness(0.72) contrast(1.06);
}

.bio {
  color: var(--ink-2);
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
  font-size: 14px;
}

.lead > .kicker:first-child {
  margin-bottom: var(--s2);
}

.lead h3 {
  font-size: var(--fs-head);
}

.role {
  margin: var(--s2) 0 var(--s3);
}

.positions {
  margin-top: var(--s7);
}

.positions h3 {
  margin-bottom: var(--s3);
}

.positions ul {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: var(--s7);
  border-top: 1px solid var(--line);
}

.positions li {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--s4);
  padding: var(--s3) 0;
  border-top: 0;
  border-bottom: 1px solid var(--line);
  color: var(--ink-2);
}

.positions .title {
  flex: none;
  color: var(--ink-3);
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

  h2 {
    margin-bottom: var(--s5);
  }

  .positions ul {
    grid-template-columns: minmax(0, 1fr);
  }

  .figures dd {
    font-size: 36px;
  }
}
</style>
