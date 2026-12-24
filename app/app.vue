<script setup lang="ts">
const head = useLocaleHead({ seo: true })

const { locale } = useI18n()

useHead(() => ({
  htmlAttrs: head.value.htmlAttrs,
  link: [
    ...head.value.link,
    {
      key: 'manifest',
      rel: 'manifest',
      href: locale.value === 'cn' ? '/site-cn.webmanifest' : '/site.webmanifest',
    },
  ],
  meta: head.value.meta,
}))
</script>

<template>
  <NuxtRouteAnnouncer />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
