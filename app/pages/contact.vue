<script setup lang="ts">
import { siteContent } from '~/composables/useSiteContent'
import { careersText } from '~/composables/useContact'
const { t } = useI18n()
const say = useLocalText()

const { data } = await useAsyncData('contact', async () => {
  const [contact, offices] = await Promise.all([
    siteContent.file('pages/contact'),
    siteContent.file('offices'),
  ])
  return contact ? { contact, offices: offices ?? [] } : null
})

await usePageSeo(() => ({
  title: `${t('nav.contact')} · ${t('site.name')}`,
  description: t('seo.contact'),
}))
</script>

<template>
  <div v-if="data" class="contact">
    <PageTitle class="title">{{ say(data.contact.heading) }}</PageTitle>
    <div class="offices">
      <OfficeCard
        v-for="(office, n) in data.offices"
        :key="office.id"
        :office="office"
        :priority="n === 0"
      />
    </div>
    <section class="careers" :class="{ alone: !data.contact.careers.photo }">
      <div v-if="data.contact.careers.photo" class="photo">
        <AppImage
          :image="data.contact.careers.photo"
          :alt="t('contact.careers')"
          sizes="(max-width: 760px) 100vw, 66vw"
          fill
        />
      </div>
      <div class="words">
        <h2>{{ t('contact.careers') }}</h2>
        <p v-if="careersText(data.contact.careers)">{{ say(data.contact.careers.body) }}</p>
        <ContactLinks
          class="reach"
          :email="data.contact.careers.email"
          :phone="data.contact.careers.phone"
        />
      </div>
    </section>
  </div>
</template>

<style scoped>
.title {
  text-align: center;
}

.offices {
  display: grid;
  grid-template-rows: repeat(4, auto);
  grid-template-columns: repeat(3, minmax(0, 1fr));
  column-gap: clamp(var(--s4), 3.4vw, var(--s6));
  row-gap: 0;
  margin-top: var(--s4);
  padding: 0 var(--pad);
}

.offices > :nth-child(n + 4) {
  margin-top: var(--s6);
}

.careers {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  column-gap: clamp(var(--s4), 3.4vw, var(--s6));
  align-items: center;
  margin-top: var(--s7);
  padding: 0 var(--pad);
}

.careers.alone {
  grid-template-columns: minmax(0, 1fr);
}

.careers .photo {
  position: relative;
  aspect-ratio: 2 / 1;
}

.careers h2 {
  font-size: var(--fs-head);
}

.careers p {
  max-width: 34ch;
  margin-top: var(--s4);
  color: var(--ink-2);
}

.careers .reach {
  margin-top: var(--s4);
}

@media (min-width: 761px) {
  .contact .title {
    padding-top: 88px;
  }

  .offices {
    margin-top: var(--s3);
  }
}

@media (min-width: 761px) and (max-width: 1000px) {
  .offices {
    display: flex;
    flex-direction: column;
    gap: var(--s6);
  }

  .offices > :nth-child(n + 4) {
    margin-top: 0;
  }
}

@media (max-width: 760px) {
  .contact .title {
    padding-bottom: var(--s2);
  }

  .offices {
    margin-top: 0;
    display: flex;
    flex-direction: column;
    gap: var(--s7);
  }

  .offices > :nth-child(n + 4) {
    margin-top: 0;
  }

  .careers {
    display: block;
  }

  .careers .photo {
    aspect-ratio: 4 / 3;
  }

  .careers .words {
    margin-top: var(--s5);
  }
}
</style>
