<script setup lang="ts">
import '../assets/editor.css'
import '../assets/content.css'
import type { NotAdded } from '../logic/uploads'
import type { Device, PreviewView, Screen, Section, SiteStatus } from '../screens'
import { words, type Lang, type WordKey } from '../words'
import type { IconName } from './EditorIcon.vue'

const props = defineProps<{
  screen: Screen
  lang: Lang
  section: Section
  back?: { to: string; label: WordKey }
  changes: number
  status: SiteStatus
  online: boolean
  loadFailed: boolean
  preview: PreviewView | null
  notAdded: NotAdded[]
  canUndo: boolean
  undoLabel: WordKey
}>()

const emit = defineEmits<{
  language: []
  signOut: []
  reload: []
  preview: []
  previewLanguage: [lang: Lang]
  previewDevice: [device: Device]
  closePreview: []
  closeNotAdded: []
  undo: []
}>()

const w = (key: WordKey) => words[key][props.lang]

useHead(() => ({
  link: [
    {
      key: 'manifest',
      rel: 'manifest',
      href: props.lang === 'cn' ? '/site-cn.webmanifest' : '/site.webmanifest',
    },
  ],
}))

const STATUS = {
  changes: 'savedHere',
  publishing: 'publishing',
  unchecked: 'notCheckedYet',
  failed: 'notLiveYet',
  'up-to-date': 'upToDate',
} as const satisfies Record<SiteStatus, WordKey>

const NAV: { id: Section; icon: IconName; to?: string }[] = [
  { id: 'projects', icon: 'projects', to: '/admin' },
  { id: 'news', icon: 'news', to: '/admin/news' },
  { id: 'awards', icon: 'awards', to: '/admin/awards' },
  { id: 'home', icon: 'home', to: '/admin/home' },
  { id: 'contact', icon: 'contact', to: '/admin/contact' },
]
</script>

<template>
  <div class="editor" :lang="lang === 'cn' ? 'zh-CN' : 'en'">
    <div v-if="screen === 'phone' || screen === 'sign-in' || screen === 'denied'" class="centre">
      <div class="panel" :class="{ phone: screen === 'phone' }">
        <div class="brand"><EditorBrand :lang="lang" /></div>
        <slot name="outside" />
        <p class="frame-foot">
          <NuxtLink v-if="screen !== 'phone'" class="btn quiet" to="/admin/help">{{
            w('troubleSigningIn')
          }}</NuxtLink>
          <button class="btn quiet" type="button" @click="emit('language')">
            {{ w('otherLanguage') }}
          </button>
          <button
            v-if="screen === 'denied'"
            class="btn quiet"
            type="button"
            @click="emit('signOut')"
          >
            {{ w('useAnotherEmail') }}
          </button>
        </p>
        <LoveLine :lang="lang" />
      </div>
    </div>
    <div v-else-if="screen === 'loading'" class="centre" role="status">
      <div class="brand"><EditorBrand :lang="lang" /></div>
      <p class="muted">{{ w('loading') }}</p>
    </div>
    <div v-else-if="screen === 'unavailable'" class="centre" role="alert">
      <div class="panel">
        <div class="brand"><EditorBrand :lang="lang" /></div>
        <h1>{{ w('unavailableTitle') }}</h1>
        <p class="soft">{{ w('unavailableBody') }}</p>
      </div>
    </div>
    <template v-else>
      <nav class="side" :aria-label="w('mainMenu')">
        <NuxtLink class="brand" to="/admin"><EditorBrand :lang="lang" /></NuxtLink>
        <template v-for="item in NAV" :key="item.id">
          <NuxtLink
            v-if="item.to"
            :to="item.to"
            class="item"
            :class="{ on: section === item.id }"
            :aria-current="section === item.id ? 'page' : undefined"
            :title="w(item.id)"
          >
            <EditorIcon :name="item.icon" /><span>{{ w(item.id) }}</span>
          </NuxtLink>
          <span v-else class="item soon" aria-disabled="true" :title="w('comingSoon')">
            <EditorIcon :name="item.icon" /><span>{{ w(item.id) }}</span>
          </span>
        </template>
        <div class="gap" />
        <NuxtLink
          class="item"
          :class="{ on: section === 'help' }"
          :aria-current="section === 'help' ? 'page' : undefined"
          to="/admin/help"
          :title="w('help')"
        >
          <EditorIcon name="help" /><span>{{ w('help') }}</span>
        </NuxtLink>
        <button class="item" type="button" :title="w('otherLanguage')" @click="emit('language')">
          <b class="lang-mark">{{ w('otherLanguageShort') }}</b><span>{{
            w('otherLanguage')
          }}</span>
        </button>
        <button class="item" type="button" :title="w('signOut')" @click="emit('signOut')">
          <EditorIcon name="logout" /><span>{{ w('signOut') }}</span>
        </button>
        <LoveLine :lang="lang" />
      </nav>
      <div class="page">
        <header class="top">
          <NuxtLink v-if="back" class="back" :to="back.to">
            <EditorIcon name="left" />{{ w(back.label) }}
          </NuxtLink>
          <div class="end">
            <span class="state" :class="{ warn: status === 'failed' }">
              <EditorIcon
                :name="status === 'failed' || status === 'unchecked' ? 'warn' : 'check'"
              />{{ w(STATUS[status]) }}
            </span>
            <button class="btn" type="button" @click="emit('preview')">
              <EditorIcon name="eye" />{{ w('preview') }}
            </button>
            <NuxtLink
              v-if="section !== 'publish'"
              class="btn"
              :class="{ primary: changes > 0 }"
              to="/admin/publish"
            >
              <EditorIcon name="publish" />{{ w('publish') }}
              <span v-if="changes" class="count">{{ changes }}</span>
            </NuxtLink>
          </div>
        </header>
        <div v-if="!online" class="banner warn" role="status">
          <EditorIcon name="offline" /><span>{{ w('offline') }}</span>
          <NuxtLink class="btn quiet" to="/admin/help">{{ w('whatToDo') }}</NuxtLink>
        </div>
        <div v-else-if="loadFailed" class="banner warn" role="status">
          <EditorIcon name="alert" /><span>{{ w('loadFailed') }}</span>
          <button class="btn" type="button" @click="emit('reload')">
            <EditorIcon name="retry" />{{ w('tryAgain') }}
          </button>
        </div>
        <slot />
      </div>
      <UndoToast :shown="canUndo" :label="w(undoLabel)" :lang="lang" @undo="emit('undo')" />
      <NotAddedDialog
        v-if="notAdded.length"
        :files="notAdded"
        :lang="lang"
        @close="emit('closeNotAdded')"
      />
      <PreviewPanel
        v-if="preview"
        :lang="lang"
        :view="preview"
        @language="(next: Lang) => emit('previewLanguage', next)"
        @device="(next: Device) => emit('previewDevice', next)"
        @close="emit('closePreview')"
      />
    </template>
  </div>
</template>
