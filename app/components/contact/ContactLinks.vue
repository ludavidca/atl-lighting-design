<script setup lang="ts">
defineProps<{ email?: string; phone?: string }>()
</script>

<template>
  <ul v-if="email || phone" class="contact-links">
    <li v-if="email">
      <a :href="`mailto:${email}`">{{ email }}</a>
    </li>
    <li v-if="phone">
      <a :href="telLink(phone)">{{ phone }}</a>
    </li>
  </ul>
</template>

<style scoped>
.contact-links {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
  font-variant-numeric: tabular-nums;
}

a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: var(--ink);
  overflow-wrap: anywhere;
  text-decoration: underline 1px transparent;
  text-underline-offset: 6px;
  transition:
    color 200ms var(--soft),
    text-decoration-color 200ms var(--soft);
}

a:is(:hover, :focus-visible) {
  color: var(--hi);
  text-decoration-color: currentcolor;
}

a:hover {
  transition-duration: var(--quick);
}
</style>
