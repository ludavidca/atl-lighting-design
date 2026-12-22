<script setup lang="ts">
import '../../assets/editor.css'
import { useEditorPage } from '../../services/page'
import { words, type WordKey } from '../../words'

definePageMeta({ i18n: false, layout: false })
useHead({ meta: [{ name: 'robots', content: 'noindex' }] })

const { editor, frame, signInStep, onFrame, onSignIn } = useEditorPage('help')
const w = (key: WordKey) => words[key][editor.lang.value]

const address = computed(() => `${location.origin}/admin`)
const email = computed(() => {
  const account = editor.account.value
  return account.kind === 'editor' ? account.email : undefined
})

function print() {
  window.print()
}
</script>

<template>
  <EditorFrame
    v-if="frame.screen === 'editor' || frame.screen === 'phone'"
    v-bind="frame"
    v-on="onFrame"
  >
    <template #outside>
      <SignInPanel :step="signInStep" :lang="frame.lang" v-on="onSignIn" />
    </template>
    <main class="narrow">
      <div class="head">
        <div>
          <h1>{{ w('help') }}</h1>
          <p class="lede">{{ w('helpLede') }}</p>
        </div>
        <div class="acts print-hide">
          <button class="btn" type="button" @click="print">{{ w('printSheet') }}</button>
        </div>
      </div>
      <HelpGuide :lang="frame.lang" :address="address" :email="email" />
    </main>
  </EditorFrame>
  <div v-else class="editor" :lang="frame.lang === 'cn' ? 'zh-CN' : 'en'">
    <main class="narrow">
      <p class="acts print-hide">
        <NuxtLink class="btn" to="/admin"
          ><EditorIcon name="left" />{{ w('backToSignIn') }}</NuxtLink
        >
        <button class="btn quiet" type="button" @click="onFrame.language">
          {{ w('otherLanguage') }}
        </button>
        <button class="btn quiet" type="button" @click="print">{{ w('printSheet') }}</button>
      </p>
      <div class="head">
        <h1>{{ w('help') }}</h1>
      </div>
      <HelpGuide :lang="frame.lang" :address="address" :email="email" />
      <p class="love">
        {{ w('love') }} <span aria-hidden="true">{{ w('heart') }}</span>
      </p>
    </main>
  </div>
</template>
