<script setup lang="ts">
import type { NavItem } from '~/composables/useSiteNav'

const props = defineProps<{
  open: boolean
  path: string
  items: NavItem[]
  homePath: string
  switchPath: string
  targetLang: string
}>()
const emit = defineEmits<{ close: [] }>()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const state = ref<'closed' | 'open' | 'closing'>('closed')

function close() {
  if (state.value !== 'open') return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    finish()
    return
  }
  state.value = 'closing'
}

function onAnimationEnd(event: AnimationEvent) {
  if (state.value === 'closing' && event.target === dialog.value) finish()
}

function finish() {
  state.value = 'closed'
  dialog.value?.close()
  emit('close')
}

function leaveFor(to: string) {
  if (to === props.path) finish()
}

watch(
  () => props.path,
  () => {
    if (state.value !== 'closed') finish()
  },
)

watch(
  () => props.open,
  (open) => {
    if (open && state.value === 'closed') {
      state.value = 'open'
      dialog.value?.showModal()
    } else if (!open && state.value === 'open') close()
  },
)
</script>

<template>
  <dialog
    ref="dialog"
    class="site-menu"
    :class="state"
    :aria-label="$t('nav.menu')"
    @cancel.prevent="close"
    @animationend="onAnimationEnd"
  >
    <div class="row">
      <NuxtLink
        class="logo"
        :to="homePath"
        :aria-label="$t('nav.home')"
        @click="leaveFor(homePath)"
      >
        <img src="~/assets/images/logo.png" alt="" width="176" height="38" />
      </NuxtLink>
      <button type="button" class="close" :aria-label="$t('nav.closeMenu')" @click="close">
        <span aria-hidden="true" class="cross" />
      </button>
    </div>
    <nav class="links" :aria-label="$t('nav.label')">
      <NuxtLink
        v-for="(item, i) in items"
        :key="item.section"
        :to="item.path"
        :class="{ on: item.current }"
        :aria-current="item.current ? 'page' : undefined"
        :autofocus="i === 0"
        @click="leaveFor(item.path)"
      >
        {{ $t(`nav.${item.section}`) }}
      </NuxtLink>
    </nav>
    <LanguageSwitch class="language" :to="switchPath" :target-lang="targetLang" />
  </dialog>
</template>

<style scoped>
.site-menu {
  position: fixed;
  inset: 0;
  z-index: 40;
  width: 100%;
  max-width: none;
  height: 100%;
  max-height: none;
  margin: 0;
  padding: 12px var(--pad) var(--s6);
  overflow-y: auto;
  overscroll-behavior: contain;
  border: 0;
  background: var(--bg);
  color: var(--ink);
  flex-direction: column;
}

.site-menu[open] {
  display: flex;
}

.site-menu::backdrop {
  background: transparent;
}

.site-menu.open {
  animation: fade-in var(--change) var(--soft) both;
}

.site-menu.open :is(.links, .language) {
  animation: fade-in var(--change) var(--out) var(--quick) both;
}

.site-menu.closing {
  animation: fade-out var(--quick) var(--soft) both;
}

.row {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
}

.logo img {
  display: block;
  width: 55px;
  height: 38px;
  object-fit: cover;
  object-position: left center;
}

.close {
  position: relative;
  width: 44px;
  height: 44px;
  margin-right: -13px;
}

.cross::before,
.cross::after {
  content: '';
  position: absolute;
  top: 22.75px;
  left: 12px;
  width: 20px;
  height: 2.5px;
  background: currentColor;
  transform: rotate(45deg);
}

.cross::after {
  transform: rotate(-45deg);
}

.links {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--s2);
  margin-top: var(--s6);
  font-family: var(--f-display);
  font-size: var(--fs-head);
}

.links a {
  color: var(--ink-3);
  transition: color 0.2s var(--soft);
}

.links a:hover {
  color: var(--hi);
}

.links a.on {
  color: var(--red);
}

.language {
  flex: none;
  align-self: flex-start;
  min-width: 44px;
  margin-top: auto;
  margin-left: 0;
  padding-left: 0;
  font-size: var(--fs-lead);
}
</style>
