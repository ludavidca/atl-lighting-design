<script setup lang="ts">
import type { Piece } from '~/composables/search'

defineProps<{ pieces: Piece[] }>()
</script>

<template>
  <template v-for="(piece, n) in pieces" :key="n"
    ><mark v-if="piece.hit">{{ piece.text }}</mark
    ><template v-else>{{ piece.text }}</template></template
  >
</template>
