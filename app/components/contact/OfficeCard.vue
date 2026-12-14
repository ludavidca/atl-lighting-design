<script setup lang="ts">
import type { Offices } from '~~/shared/schema/content'

const props = withDefaults(defineProps<{ office: Offices[number]; priority?: boolean }>(), {
  priority: false,
})

const { t } = useI18n()
const say = useLocalText()
const name = computed(() => say(props.office.name))
const lines = computed(() => addressLines(say(props.office.address)))
const mapLabel = computed(() => t('contact.map', { name: name.value }))
</script>

<template>
  <section class="office">
    <div v-if="office.photo" class="photo">
      <AppImage
        :image="office.photo"
        :alt="name"
        sizes="(max-width: 760px) 100vw, 33vw"
        :priority="priority"
        fill
      />
    </div>
    <span v-else class="blank" />
    <h2>{{ name }}</h2>
    <a class="address" :href="mapLink(office)" target="_blank" rel="noopener" :title="mapLabel">
      <address>
        <span v-for="(line, n) in lines.slice(0, -1)" :key="n">{{ line }}</span>
        <span>
          {{ lines.at(-1) }}
          <span class="sr-only">{{ mapLabel }}</span>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 14.5s-4.5-4.6-4.5-8a4.5 4.5 0 0 1 9 0c0 3.4-4.5 8-4.5 8Z" />
            <circle cx="8" cy="6.5" r="1.6" />
          </svg>
        </span>
      </address>
    </a>
    <ContactLinks class="reach" :email="office.email" :phone="office.phone" />
  </section>
</template>

<style scoped>
.office {
  display: grid;
  grid-row: span 4;
  grid-template-rows: subgrid;
  align-content: start;
}

.photo {
  position: relative;
  aspect-ratio: 3 / 2;
}

h2 {
  margin-top: var(--s3);
  font-size: var(--fs-name);
  line-height: 1.3;
}

.address {
  display: block;
  margin-top: var(--s3);
  color: var(--ink-2);
  transition: color 200ms var(--soft);
}

address {
  font-style: normal;
  line-height: 1.75;
}

address > span {
  display: block;
}

svg {
  display: inline-block;
  width: 14px;
  height: 14px;
  margin-left: 0.3em;
  vertical-align: -1px;
  fill: none;
  stroke: currentcolor;
  stroke-width: 1.2;
}

.reach {
  margin-top: var(--s2);
}

@media (max-width: 760px) {
  .office {
    display: block;
  }

  .blank {
    display: none;
  }

  h2 {
    font-size: 19px;
  }
}
</style>
