<script setup lang="ts">
defineProps<{ sections: { id: string; label: string }[]; label: string }>()

function jump(id: string) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  document.getElementById(id)?.scrollIntoView({ behavior: still ? 'auto' : 'smooth' })
}
</script>

<template>
  <nav class="jump seg" :aria-label="label">
    <button v-for="section in sections" :key="section.id" type="button" @click="jump(section.id)">
      {{ section.label }}
    </button>
  </nav>
</template>
