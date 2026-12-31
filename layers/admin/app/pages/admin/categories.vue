<script setup lang="ts">
import {
  addCategory,
  deleteCategory,
  listCategories,
  moveCategory,
  projectCount,
  renameCategory,
  settleCategoryId,
} from '../../logic/categories'
import { fieldProblems } from '../../logic/publishing'
import { useEditorPage } from '../../services/page'
import { words, type WordKey } from '../../words'

definePageMeta({ i18n: false, layout: false })

const { editor, frame, signInStep, onFrame, onSignIn } = useEditorPage('projects', {
  to: '/admin',
  label: 'projects',
})
const w = (key: WordKey) => words[key][editor.lang.value]

const categories = computed(() => (editor.draft.value ? listCategories(editor.draft.value) : []))
const found = computed(() => fieldProblems(editor.found.value, 'categories.json'))
const count = (id: string) => (editor.draft.value ? projectCount(editor.draft.value, id) : 0)
const refused = ref<string>()
const dragging = ref<number>()

const MOVES: Record<string, number> = { ArrowUp: -1, ArrowDown: 1 }

function move(from: number, to: number) {
  if (to < 0 || to >= categories.value.length) return
  editor.edit((draft) => moveCategory(draft, from, to))
}

function onKey(event: KeyboardEvent, index: number) {
  const step = MOVES[event.key]
  if (step === undefined) return
  event.preventDefault()
  move(index, index + step)
}

function drop(index: number) {
  if (dragging.value !== undefined) move(dragging.value, index)
  dragging.value = undefined
}

function add() {
  editor.edit((draft) => addCategory(draft).draft)
}

function remove(id: string) {
  const draft = editor.draft.value
  if (!draft) return
  const next = deleteCategory(draft, id)
  if (next === 'in-use') refused.value = id
  else {
    refused.value = undefined
    editor.remove(() => next, 'categoryDeleted')
  }
}

const problem = (index: number, side: 'en' | 'cn') => found.value[`${String(index)}.name.${side}`]
const ICONS = ['culture', 'landscape', 'office', 'hospitality'] as const
const icon = (index: number) => ICONS[Math.min(index, ICONS.length - 1)] ?? 'culture'
const countLabel = (id: string) => {
  const n = count(id)
  return n === 1 ? w('oneProject') : `${String(n)} ${w('projectsCount')}`
}
const SIDES = [
  { side: 'cn', lang: 'zh-CN', label: 'chineseName' },
  { side: 'en', lang: 'en', label: 'englishName' },
] as const
</script>

<template>
  <EditorFrame v-bind="frame" v-on="onFrame">
    <template #outside>
      <SignInPanel :step="signInStep" :lang="frame.lang" v-on="onSignIn" />
    </template>
    <main class="narrow">
      <div class="head">
        <div>
          <h1>{{ w('categories') }}</h1>
          <p class="lede">{{ w('categoriesHelp') }}</p>
        </div>
        <div class="acts">
          <button class="btn primary" type="button" @click="add">
            <EditorIcon name="plus" />{{ w('addCategory') }}
          </button>
        </div>
      </div>
      <div class="list">
        <div
          v-for="(item, index) in categories"
          :key="item.id"
          class="catrow"
          :class="{ dragging: dragging === index }"
          draggable="true"
          @dragstart="dragging = index"
          @dragend="dragging = undefined"
          @dragover.prevent
          @drop.prevent="drop(index)"
        >
          <button
            class="grip"
            type="button"
            :aria-label="w('dragOrArrows')"
            @keydown="onKey($event, index)"
          >
            <EditorIcon name="drag" />
          </button>
          <span class="caticon" aria-hidden="true"><EditorIcon :name="icon(index)" /></span>
          <input
            v-for="{ side, lang, label } in SIDES"
            :key="side"
            class="input"
            :lang="lang"
            :value="item.name[side]"
            :placeholder="side === 'en' ? words.englishName.en : w(label)"
            :aria-label="w(label)"
            :aria-invalid="problem(index, side) ? 'true' : undefined"
            @input="
              editor.edit((draft) =>
                renameCategory(draft, item.id, side, ($event.target as HTMLInputElement).value),
              )
            "
            @change="side === 'en' && editor.edit((draft) => settleCategoryId(draft, item.id))"
          />
          <NuxtLink
            v-if="count(item.id)"
            class="number"
            :to="{ path: '/admin', query: { category: item.id } }"
            >{{ countLabel(item.id) }} {{ w('chevron') }}</NuxtLink
          >
          <span v-else class="number muted">{{ countLabel(item.id) }}</span>
          <button
            class="iconbtn del"
            type="button"
            :aria-label="w('deleteCategory')"
            @click="remove(item.id)"
          >
            <EditorIcon name="trash" />
          </button>
          <template v-for="{ side, label } in SIDES" :key="side">
            <p v-if="problem(index, side)" class="note bad catnote">
              <EditorIcon name="alert" /><span
                >{{ w(label) }}{{ w('colon') }}{{ problem(index, side)?.[frame.lang] }}</span
              >
            </p>
          </template>
        </div>
      </div>
      <p v-if="refused" class="note bad" role="alert">
        <EditorIcon name="alert" /><span>{{ w('categoryInUse') }}</span>
      </p>
      <p class="small muted list-note">{{ w('iconsAskDavid') }}</p>
    </main>
  </EditorFrame>
</template>
