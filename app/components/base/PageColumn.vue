<script setup lang="ts">
withDefaults(defineProps<{ measure?: 'project' | 'article' }>(), { measure: 'project' })
</script>

<template>
  <div class="page-column" :class="measure">
    <slot />
    <div v-if="$slots.facts || $slots.body" class="info">
      <dl v-if="$slots.facts" class="facts">
        <slot name="facts" />
      </dl>
      <div class="body">
        <slot name="body" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.page-column {
  --col: max(680px, min(1120px, calc((100vh - 320px) * 1.5)));
  width: 100%;
  max-width: calc(var(--col) + var(--pad) * 2);
  margin: 0 auto;
  padding: 0 var(--pad);
}

.page-column.article {
  --col: 760px;
}

@media (max-height: 500px) {
  .page-column.project {
    --col: calc((100svh - 96px) * 1.5);
  }
}

.info {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  column-gap: var(--s3);
  align-items: start;
  margin-top: var(--s6);
  padding-top: var(--s6);
  border-top: 1px solid var(--line);
}

.facts {
  display: flex;
  flex-direction: column;
  gap: var(--s4);
  margin: 0;
  padding-right: var(--s6);
}

.facts :deep(dt) {
  margin-bottom: var(--s1);
}

.facts :deep(dd) {
  margin-inline: 0;
  font-size: var(--fs-small);
  line-height: 1.55;
  text-wrap: pretty;
}

.facts :deep(dd + dd) {
  margin-top: var(--s2);
}

.body {
  grid-column: 2 / -1;
  max-width: 68ch;
  color: var(--ink-2);
  font-size: var(--fs-body);
  line-height: 1.8;
}

.info:not(:has(.facts)) .body {
  grid-column: 1 / -1;
}

.body :deep(p + p) {
  margin-top: 1.1em;
}

.body :deep(p:first-child) {
  color: var(--ink);
  font-size: var(--fs-lead);
  line-height: 1.65;
}

@media (max-width: 760px) {
  .info {
    display: flex;
    flex-direction: column;
    margin-top: var(--s5);
    padding-top: var(--s4);
  }

  .facts {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--s4) var(--s3);
    width: 100%;
    padding: 0 0 var(--s4);
    border-bottom: 1px solid var(--line);
  }

  .facts :deep(.wide) {
    grid-column: 1 / -1;
  }

  .body {
    margin-top: var(--s4);
  }

  .body :deep(p:first-child) {
    font-size: var(--fs-body);
  }
}
</style>
