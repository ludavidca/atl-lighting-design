<script setup lang="ts">
import type { FilterItem } from '~/composables/useProjects'

const props = defineProps<{ items: FilterItem[]; label: string; buttonName: string }>()
const emit = defineEmits<{ choose: [id: string | null] }>()

const open = ref(false)
const current = computed(() => props.items.find((item) => item.current) ?? props.items[0])

function pick(item: FilterItem) {
  if (item.current) open.value = false
  emit('choose', item.id)
}

watch(
  () => current.value?.id,
  () => (open.value = false),
)
</script>

<template>
  <nav class="category-filter" :aria-label="label" @keydown.esc="open = false">
    <ul class="row">
      <li v-for="item in items" :key="item.id ?? ''">
        <a
          :href="item.to"
          :class="{ on: item.current }"
          :aria-current="item.current || undefined"
          @click.exact.prevent="pick(item)"
        >
          {{ item.name }}
        </a>
      </li>
    </ul>
    <button
      type="button"
      class="toggle"
      :aria-expanded="open"
      aria-controls="category-sheet"
      :aria-label="buttonName"
      @click="open = !open"
    >
      {{ current?.name }}
      <svg viewBox="0 0 12 8" width="12" height="8" aria-hidden="true" :class="{ up: open }">
        <path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.5" />
      </svg>
    </button>
    <button
      v-if="open"
      class="shade"
      type="button"
      tabindex="-1"
      aria-hidden="true"
      @click="open = false"
    />
    <ul v-show="open" id="category-sheet" class="sheet" data-header-clear>
      <li v-for="item in items" :key="item.id ?? ''">
        <a
          :href="item.to"
          :class="{ on: item.current }"
          :aria-current="item.current || undefined"
          @click.exact.prevent="pick(item)"
        >
          {{ item.name }}
        </a>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
.category-filter {
  margin-left: auto;
  font-size: var(--fs-small);
}

.row {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0 var(--s5);
}

a {
  display: flex;
  align-items: center;
  min-height: 44px;
  color: var(--ink-3);
  line-height: 24px;
  white-space: nowrap;
  transition: color 200ms var(--soft);
}

a:hover {
  color: var(--hi);
}

a.on,
a.on:hover {
  color: var(--red);
}

.toggle,
.sheet {
  display: none;
}

@media (max-width: 860px) {
  .category-filter {
    margin-left: 0;
  }

  .row {
    display: none;
  }

  .toggle {
    display: flex;
    align-items: center;
    gap: var(--s2);
    min-height: 44px;
    color: var(--red);
    font-weight: 500;
    white-space: nowrap;
  }

  .toggle svg {
    transition: transform 0.25s ease;
  }

  .sheet {
    animation: drop 240ms var(--out);
  }

  .shade {
    position: absolute;
    top: 100%;
    right: 0;
    left: 0;
    height: 100vh;
    z-index: 3;
    background: var(--bg);
    cursor: default;
    animation: fade-in 220ms ease;
  }

  .toggle svg.up {
    transform: rotate(180deg);
  }

  .sheet {
    position: absolute;
    top: 100%;
    right: 0;
    left: 0;
    z-index: 4;
    display: block;
    padding: 0 var(--pad);
    background: var(--bg);
  }

  .sheet a {
    display: flex;
    align-items: center;
    box-sizing: border-box;
    min-height: 48px;
    border-top: 1px solid var(--line);
    color: var(--ink-2);
    font-size: var(--fs-body);
    line-height: 1.3;
  }

  .sheet li:last-child a {
    border-bottom: 1px solid var(--line);
  }

  .sheet a.on {
    color: var(--red);
    font-weight: 500;
  }
}

@keyframes drop {
  from {
    opacity: 0;
    transform: translateY(-8px);
  }
}
</style>
