<script setup lang="ts">
import type { NavItem } from '~/composables/useSiteNav'

defineProps<{
  path: string
  items: NavItem[]
  homePath: string
  switchPath: string
  targetLang: string
  tone: 'photo' | 'page'
  visibility: 'shown' | 'gone' | 'aside'
  shade: 'clear' | 'over'
}>()

const menu = ref(false)
const burger = useTemplateRef<HTMLButtonElement>('burger')

function closeMenu(stay: boolean) {
  if (!menu.value) return
  menu.value = false
  if (stay) burger.value?.focus()
}

let wide: MediaQueryList | undefined
const onWiden = () => {
  if (wide?.matches) menu.value = false
}
onMounted(() => {
  wide = window.matchMedia('(min-width: 761px)')
  wide.addEventListener('change', onWiden)
})
onBeforeUnmount(() => wide?.removeEventListener('change', onWiden))
</script>

<template>
  <header class="site-header" :class="[tone, visibility, shade]">
    <NuxtLink class="logo" :to="homePath" :aria-label="$t('nav.home')">
      <img src="~/assets/images/logo.png" alt="" width="176" height="24" />
    </NuxtLink>
    <div class="bar">
      <nav class="nav" :aria-label="$t('nav.label')">
        <NuxtLink
          v-for="item in items"
          :key="item.section"
          :to="item.path"
          :class="{ on: item.current }"
          :aria-current="item.current ? 'page' : undefined"
        >
          {{ $t(`nav.${item.section}`) }}
        </NuxtLink>
      </nav>
      <div class="search-slot">
        <slot name="search" />
      </div>
      <LanguageSwitch class="language" :to="switchPath" :target-lang="targetLang" />
      <button
        ref="burger"
        type="button"
        class="burger"
        :aria-label="$t('nav.menu')"
        aria-haspopup="dialog"
        :aria-expanded="menu"
        @click="menu = true"
      >
        <i /><i /><i />
      </button>
    </div>
  </header>
  <SiteMenu
    :open="menu"
    :path="path"
    :items="items"
    :home-path="homePath"
    :switch-path="switchPath"
    :target-lang="targetLang"
    @close="closeMenu"
  />
</template>

<style scoped>
.site-header {
  position: fixed;
  top: 0;
  right: 0;
  left: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s4);
  padding: var(--s3) var(--pad);
  background: linear-gradient(rgb(0 0 0 / 0.5), rgb(28 28 28 / 0.2), rgb(37 37 37 / 0));
  pointer-events: none;
  transition: opacity var(--change) var(--out);
}

.site-header > *,
.bar > * {
  pointer-events: auto;
}

.site-header.over {
  background: linear-gradient(rgb(8 8 10 / 0.92), rgb(8 8 10 / 0.66) 60%, rgb(8 8 10 / 0));
}

.site-header:is(.gone, .aside) {
  opacity: 0;
  transition-timing-function: var(--soft);
}

.site-header.aside {
  transition-duration: 120ms;
}

.site-header.gone:not(:has(:focus-visible)) * {
  pointer-events: none;
}

.site-header:is(.gone, .aside):has(:focus-visible) {
  opacity: 1;
}

@media (hover: hover) {
  .site-header.aside:hover {
    opacity: 1;
  }
}

@media (hover: none) {
  .site-header.aside:not(:has(:focus-visible)) * {
    pointer-events: none;
  }
}

.site-header.photo:not(.over) {
  background: none;
}

.site-header.photo:not(.over)::before {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  z-index: -1;
  height: 148px;
  background: linear-gradient(
    rgb(8 8 10 / 0.7),
    rgb(8 8 10 / 0.52) 30%,
    rgb(8 8 10 / 0.22) 66%,
    rgb(8 8 10 / 0)
  );
  pointer-events: none;
}

.logo {
  display: flex;
  align-items: center;
  min-height: 44px;
}

.logo img {
  display: block;
  width: 176px;
  height: auto;
  translate: 0 6px;
  filter: drop-shadow(0 1px 3px rgb(0 0 0 / 0.75)) drop-shadow(0 0 14px rgb(0 0 0 / 0.45));
}

.bar {
  display: flex;
  align-items: center;
  gap: var(--s5);
  font-size: var(--fs-small);
}

.nav {
  display: flex;
  align-items: center;
  gap: var(--s5);
}

.nav a {
  position: relative;
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: var(--ink-nav);
  white-space: nowrap;
  transition: color 0.2s var(--soft);
}

.nav a::after {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 100%;
  min-width: 44px;
  transform: translateX(-50%);
}

.nav a:hover {
  color: var(--hi);
  transition-duration: var(--quick);
}

.nav a.on {
  color: var(--red);
  font-weight: 500;
}

.photo .nav a:not(.on) {
  color: var(--ink);
}

.search-slot {
  display: contents;
}

.photo .search-slot {
  --search-ink: var(--ink);
}

.burger {
  position: relative;
  display: none;
  width: 44px;
  height: 44px;
  margin-right: -10px;
  filter: drop-shadow(0 1px 3px rgb(0 0 0 / 0.8));
}

.burger i {
  position: absolute;
  right: 10px;
  width: 24px;
  height: 1.5px;
  background: currentColor;
}

.burger i:nth-child(1) {
  top: 15px;
}

.burger i:nth-child(2) {
  top: 21px;
}

.burger i:nth-child(3) {
  top: 27px;
  width: 16px;
}

@media (max-width: 760px) {
  .site-header {
    padding-top: 12px;
  }

  .site-header.over {
    background: none;
  }

  .site-header.over::after {
    content: '';
    position: absolute;
    top: 0;
    right: 0;
    left: 0;
    z-index: -1;
    height: 110px;
    background: linear-gradient(
      var(--bg) 0 48%,
      rgb(11 11 13 / 0.82) 62%,
      rgb(11 11 13 / 0.5) 76%,
      rgb(11 11 13 / 0.2) 89%,
      rgb(11 11 13 / 0)
    );
    pointer-events: none;
  }

  .logo img {
    width: 55px;
    height: 24px;
    object-fit: cover;
    object-position: left center;
  }

  .bar .nav,
  .bar .language {
    display: none;
  }

  .bar {
    gap: 12px;
  }

  .burger {
    display: block;
  }
}
</style>
