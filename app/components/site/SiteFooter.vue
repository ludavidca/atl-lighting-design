<script setup lang="ts">
defineProps<{ owner: string; places: string }>()
</script>

<template>
  <footer class="site-footer">
    <span>{{ owner }}</span>
    <span>{{ places }}</span>
  </footer>
</template>

<style scoped>
.site-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 12px var(--s5);
  padding: var(--s3) var(--pad);
  border-top: 1px solid var(--line);
  color: var(--ink-3);
  font-size: var(--fs-small);
}
</style>
