<script setup lang="ts">
import '../assets/help.css'
import { words, type Lang, type WordKey } from '../words'

const props = defineProps<{ lang: Lang; address: string; email?: string }>()

const w = (key: WordKey) => words[key][props.lang]
</script>

<template>
  <div class="help print-hide">
    <HelpTopics :lang="lang">
      <dl class="where">
        <div>
          <dt>{{ w('editorAddress') }}</dt>
          <dd>{{ address }}</dd>
        </div>
        <div>
          <dt>{{ w('signInEmail') }}</dt>
          <dd>{{ email ?? w('registeredEmail') }}</dd>
        </div>
      </dl>
    </HelpTopics>
  </div>
  <div class="help-sheet" lang="zh-CN">
    <h1>{{ words.helpSheetTitle.cn }}</h1>
    <HelpTopics lang="cn">
      <div class="blanks">
        <p>{{ words.editorAddress.cn }}{{ words.colon.cn }}{{ address }}</p>
        <p>{{ words.signInEmail.cn }}{{ words.colon.cn }}{{ email }}</p>
      </div>
    </HelpTopics>
    <LoveLine lang="cn" />
  </div>
</template>
