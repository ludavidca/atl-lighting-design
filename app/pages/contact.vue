<script setup lang="ts">
import { siteContent } from '~/composables/useSiteContent'
const { t } = useI18n()
const say = useLocalText()

const { data } = await useAsyncData('contact', async () => {
  const [contact, offices] = await Promise.all([
    siteContent.file('pages/contact'),
    siteContent.file('offices'),
  ])
  return contact ? { contact, offices: offices ?? [] } : null
})

useHead({ title: () => (data.value ? say(data.value.contact.heading) : t('nav.contact')) })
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
        <p>{{ say(data.contact.careers.body) }}</p>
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
  margin-bottom: var(--s4);
  font-size: var(--fs-head);
}

.careers p {
  max-width: 34ch;
  color: var(--ink-2);
}

.careers .reach {
  margin-top: var(--s3);
}

@media (min-width: 761px) {
  .contact .title {
    padding-top: 88px;
  }

  .offices {
    margin-top: var(--s3);
  }
}

@media (max-width: 760px) {
  .careers h2 {
    font-size: 24px;
  }

  :lang(zh-Hans) .careers h2 {
    font-size: 22px;
  }

  .contact .title {
    padding-bottom: var(--s2);
  }

  .contact .title :deep(h1) {
    font-size: 30px;
  }

  :lang(zh-Hans) .contact .title {
    padding-top: 60px;
    padding-bottom: 12px;
  }

  :lang(zh-Hans) .contact .title :deep(h1) {
    font-size: 27px;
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
    margin-top: var(--s8);
  }

  .careers .photo {
    aspect-ratio: 4 / 3;
  }

  .careers .words {
    margin-top: var(--s5);
  }
}
</style>
