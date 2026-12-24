<script setup lang="ts">
import type { SendFailure } from '../logic/sign-in'
import type { SignInStep } from '../screens'
import { words, type Lang, type WordKey } from '../words'

const props = defineProps<{ step: SignInStep; lang: Lang }>()
const emit = defineEmits<{ send: [email: string]; confirm: [email: string]; again: [] }>()

const w = (key: WordKey) => words[key][props.lang]
const SEND_PROBLEMS = {
  send: 'sendFailed',
  check: 'robotCheckFailed',
  unreachable: 'robotCheckUnreachable',
} as const satisfies Record<SendFailure, WordKey>
const email = ref('')
const copy = ref<'idle' | 'copied' | 'failed'>('idle')

async function copyAddress() {
  try {
    await navigator.clipboard.writeText(`${location.origin}/admin`)
    copy.value = 'copied'
  } catch {
    copy.value = 'failed'
  }
}

function submit() {
  if (props.step.kind === 'need-email') emit('confirm', email.value.trim())
  else emit('send', email.value.trim())
}
</script>

<template>
  <template v-if="step.kind === 'phone'">
    <EditorIcon name="laptop" />
    <h1>{{ w('openOnComputer') }}</h1>
    <p class="soft">{{ w('openOnComputerBody') }}</p>
    <p class="frame-gap">
      <button class="btn primary wide" type="button" @click="copyAddress">
        {{ w(copy === 'copied' ? 'addressCopied' : 'copyAddress') }}
      </button>
    </p>
    <p v-if="copy === 'failed'" class="small muted" role="alert">{{ w('copyFailed') }}</p>
  </template>
  <template v-else-if="step.kind === 'signing-in'">
    <h1 role="status">{{ w('signingIn') }}</h1>
  </template>
  <template v-else-if="step.kind === 'denied'">
    <h1>{{ w('deniedTitle') }}</h1>
    <p class="muted">{{ w('deniedBody') }}</p>
    <p class="small muted">{{ step.email }}</p>
  </template>
  <template v-else-if="step.kind === 'expired'">
    <h1>{{ w('expiredTitle') }}</h1>
    <p class="muted">{{ w('expiredBody') }}</p>
    <p class="frame-gap">
      <button class="btn primary" type="button" @click="emit('again')">
        {{ w('sendNewLink') }}
      </button>
    </p>
  </template>
  <template v-else-if="step.kind === 'sent'">
    <h1>{{ w('checkEmail') }}</h1>
    <p class="soft">{{ w('linkSentTo') }} {{ step.email }}</p>
    <p class="small muted frame-gap">{{ w('openLinkHere') }}</p>
    <button class="btn quiet" type="button" @click="emit('again')">
      {{ w('useAnotherEmail') }}
    </button>
  </template>
  <template v-else>
    <h1>{{ step.kind === 'need-email' ? w('confirmEmailTitle') : w('signIn') }}</h1>
    <p class="muted frame-gap">
      {{ step.kind === 'need-email' ? w('confirmEmailBody') : w('signInBody') }}
    </p>
    <form @submit.prevent="submit">
      <div class="field">
        <label for="sign-in-email">{{ w('email') }}</label>
        <input
          id="sign-in-email"
          v-model="email"
          class="input"
          type="email"
          required
          autocomplete="email"
          :placeholder="w('emailExample')"
        />
        <p v-if="step.kind === 'form' && step.problem !== 'none'" class="note bad" role="alert">
          <EditorIcon name="alert" /><span>{{ w(SEND_PROBLEMS[step.problem]) }}</span>
        </p>
      </div>
      <button class="btn primary wide" type="submit">
        <EditorIcon name="mail" />{{ step.kind === 'need-email' ? w('signIn') : w('sendLink') }}
      </button>
    </form>
    <p class="small muted frame-gap">{{ w('openEmailOnComputer') }}</p>
  </template>
</template>
