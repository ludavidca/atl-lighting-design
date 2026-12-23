<script setup lang="ts">
const head = useLocaleHead({ seo: false })

const { locale } = useI18n()

useHead(() => ({
  htmlAttrs: head.value.htmlAttrs,
  link: [
    {
      key: 'manifest',
      rel: 'manifest',
      href: locale.value === 'cn' ? '/site-cn.webmanifest' : '/site.webmanifest',
    },
  ],
}))
</script>

<template>
  <NuxtRouteAnnouncer />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
