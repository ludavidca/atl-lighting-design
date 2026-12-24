<script setup lang="ts">
import type { Text } from '~~/shared/schema/content'
import { words, type Lang, type WordKey } from '../words'

type Side = 'en' | 'cn'

const props = withDefaults(
  defineProps<{
    id: string
    label: Text
    value: Partial<Text> | undefined
    lang: Lang
    rows?: number
    problems?: Partial<Record<Side, Text>>
    marked?: Side[]
    sideLabels?: Record<Side, Text>
  }>(),
  { rows: 0, problems: () => ({}), marked: () => [], sideLabels: undefined },
)

const emit = defineEmits<{
  update: [side: Side, value: string]
  confirm: [side: Side]
  settle: [side: Side]
}>()

const w = (key: WordKey) => words[key][props.lang]
const sides = computed<Side[]>(() => (props.lang === 'cn' ? ['cn', 'en'] : ['en', 'cn']))
const name = (side: Side) =>
  props.sideLabels?.[side][props.lang] ??
  `${props.label[props.lang]}${w(side === 'cn' ? 'inChinese' : 'inEnglish')}`
const inputValue = (event: Event) => (event.target as HTMLInputElement | HTMLTextAreaElement).value
</script>

<template>
  <div class="pair">
    <div v-for="side in sides" :key="side" class="field">
      <label :for="`${id}-${side}`">{{ name(side) }}</label>
      <textarea
        v-if="rows"
        :id="`${id}-${side}`"
        class="input"
        :rows="rows"
        :lang="side === 'cn' ? 'zh-CN' : 'en'"
        :value="value?.[side] ?? ''"
        :aria-invalid="problems[side] ? 'true' : undefined"
        @input="emit('update', side, inputValue($event))"
        @change="emit('settle', side)"
      />
      <input
        v-else
        :id="`${id}-${side}`"
        class="input"
        autocomplete="off"
        :lang="side === 'cn' ? 'zh-CN' : 'en'"
        :value="value?.[side] ?? ''"
        :aria-invalid="problems[side] ? 'true' : undefined"
        @input="emit('update', side, inputValue($event))"
        @change="emit('settle', side)"
      />
      <p v-if="problems[side]" class="note bad">
        <EditorIcon name="alert" /><span
          >{{ name(side) }}{{ w('colon') }}{{ problems[side][lang] }}</span
        >
      </p>
      <p v-if="marked.includes(side)" class="note warn machine">
        <EditorIcon name="warn" /><span>{{ w('machineTranslated') }}</span>
        <button class="btn quiet" type="button" @click="emit('confirm', side)">
          <EditorIcon name="check" />{{ w('confirmTranslation') }}
        </button>
      </p>
    </div>
  </div>
</template>
