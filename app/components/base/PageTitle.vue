<template>
  <div class="page-title">
    <h1 data-reveal="self"><slot /></h1>
    <slot name="aside" />
  </div>
</template>

<style scoped>
.page-title {
  position: relative;
  padding: 80px var(--pad) var(--s3);
}

.page-title h1 {
  font-size: var(--fs-page);
  line-height: 1.15;
}

@media (max-width: 760px) {
  .page-title {
    padding-top: var(--s7);
    padding-bottom: var(--s2);
  }
}
</style>
