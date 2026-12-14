<script setup lang="ts">
import '../assets/help.css'
import { HELP, HELP_FIRST } from '../help'
import { words, type Lang, type WordKey } from '../words'

const props = defineProps<{ lang: Lang; address: string; email?: string }>()

const w = (key: WordKey) => words[key][props.lang]
</script>

<template>
  <div class="help">
    <h1 class="print-only">{{ w('helpSheetTitle') }}</h1>
    <div class="vpn">
      <EditorIcon name="offline" /><b>{{ HELP_FIRST[lang] }}</b>
    </div>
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
    <div class="helpgrid">
      <section v-for="topic in HELP" :key="topic.title.en" class="sec">
        <h3>{{ topic.title[lang] }}</h3>
        <ol>
          <li v-for="step in topic.steps" :key="step.en">{{ step[lang] }}</li>
        </ol>
      </section>
    </div>
    <p class="love print-only">
      {{ w('love') }} <span aria-hidden="true">{{ w('heart') }}</span>
    </p>
  </div>
</template>
