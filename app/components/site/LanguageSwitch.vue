<script setup lang="ts">
const props = defineProps<{ to: string; targetLang: string }>()
const fade = useLanguageFade()

function go(event: MouseEvent) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
  event.preventDefault()
  void fade(props.to)
}
</script>

<template>
  <NuxtLink
    class="language-switch"
    :to="to"
    :lang="targetLang"
    :aria-label="$t('language.switchTo')"
    @click="go"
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
}
</style>
