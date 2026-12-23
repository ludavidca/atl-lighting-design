<script setup lang="ts">
defineProps<{ to: string; targetLang: string }>()
</script>

<template>
  <NuxtLink
    class="language-switch"
    :to="to"
    :lang="targetLang"
    :aria-label="$t('language.switchTo')"
  >
    {{ $t('language.other') }}
  </NuxtLink>
</template>

<style scoped>
.language-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 14px;
  margin: 0 -14px;
  transition: color 200ms var(--soft);
}
</style>
