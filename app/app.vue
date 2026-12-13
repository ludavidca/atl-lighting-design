<script setup lang="ts">
const head = useLocaleHead({ seo: false })

useHead(() => ({ htmlAttrs: head.value.htmlAttrs }))
</script>

<template>
  <NuxtRouteAnnouncer />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
