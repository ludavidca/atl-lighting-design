<script setup lang="ts">
import type { Offices } from '~~/shared/schema/content'

const props = withDefaults(defineProps<{ office: Offices[number]; priority?: boolean }>(), {
  priority: false,
})

const { t } = useI18n()
const say = useLocalText()
const name = computed(() => say(props.office.name))
const lines = computed(() => addressLines(say(props.office.address)))
const mapLabel = computed(() => t('contact.map', { address: lines.value.join(', ') }))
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
    <address class="address">
      <span v-for="(line, n) in lines.slice(0, -1)" :key="n">{{ line }}</span>
      <span>
        {{ lines.at(-1)
        }}<a
          class="pin"
          :href="mapLink(office)"
          target="_blank"
          rel="noopener"
          :aria-label="mapLabel"
          :title="t('contact.mapWord')"
          ><svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
            <circle cx="12" cy="10" r="2.3" /></svg
        ></a>
      </span>
    </address>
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
  margin-top: var(--s4);
  font-size: var(--fs-name);
  line-height: 1.3;
}

.address {
  margin-top: var(--s3);
  color: var(--ink-2);
  font-style: normal;
  line-height: 1.75;
}

.address > span {
  display: block;
}

.pin {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin: -12px 0 -12px -4px;
  color: var(--ink-2);
  vertical-align: middle;
  transition: color 200ms var(--soft);
}

.pin:hover,
.pin:focus-visible {
  color: var(--hi);
}

svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentcolor;
  stroke-width: 1.5;
}

.reach {
  margin-top: var(--s3);
}

@media (min-width: 761px) and (max-width: 1000px) {
  .office {
    grid-template-rows: auto auto 1fr;
    grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
    grid-row: auto;
    column-gap: var(--s5);
  }

  .photo,
  .blank {
    grid-row: 1 / -1;
  }

  h2 {
    margin-top: 0;
  }
}

@media (max-width: 760px) {
  .office {
    display: block;
  }

  .blank {
    display: none;
  }
}
</style>
