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
const emit = defineEmits<{ close: [stay: boolean] }>()
const CROSS = '×'

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const state = ref<'closed' | 'open' | 'closing'>('closed')

let away: 'no' | 'pointer' | 'keyboard' = 'no'

function leave(event: MouseEvent) {
  const link = event.currentTarget
  if (link instanceof HTMLAnchorElement && link.pathname !== location.pathname)
    away = event.detail ? 'pointer' : 'keyboard'
  close()
}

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
  if (away === 'pointer' && document.activeElement instanceof HTMLElement)
    document.activeElement.blur()
  if (away === 'keyboard')
    document.querySelector<HTMLElement>('#main')?.focus({ preventScroll: true })
  emit('close', away === 'no')
  away = 'no'
}

watch(
  () => props.path,
  () => {
    if (state.value === 'open') finish()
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
    @close="state !== 'closed' && finish()"
    @animationend="onAnimationEnd"
  >
    <div class="row">
      <NuxtLink class="logo" :to="homePath" :aria-label="$t('nav.home')" @click="leave">
        <img src="~/assets/images/logo.png" alt="" width="176" height="24" />
      </NuxtLink>
      <button type="button" class="close" :aria-label="$t('nav.closeMenu')" @click="close">
        <span aria-hidden="true">{{ CROSS }}</span>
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
        @click="leave"
      >
        {{ $t(`nav.${item.section}`) }}
      </NuxtLink>
    </nav>
    <LanguageSwitch class="language" :to="switchPath" :target-lang="targetLang" @click="leave" />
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
  animation: fade-out var(--quick) linear both;
}

.row {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
}

.logo {
  display: flex;
  align-items: center;
  min-height: 44px;
}

.logo img {
  display: block;
  width: 55px;
  height: 24px;
  object-fit: cover;
  object-position: left center;
}

.close {
  width: 44px;
  height: 44px;
  margin-right: -13px;
  transition: color 200ms var(--soft);
  font-size: 30px;
  font-weight: 300;
  line-height: 1;
  text-align: center;
}

.links {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--s2);
  margin-top: var(--s6);
  font-family: var(--f-display);
  font-size: 28px;
}

.links a {
  color: var(--ink-3);
  transition: color 0.2s var(--soft);
}

.links a.on {
  color: var(--red-text);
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
