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
    editor.draft.value = next
  }
}

const problem = (index: number, side: 'en' | 'cn') => found.value[`${String(index)}.name.${side}`]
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
          <div class="field">
            <input
              class="input"
              lang="zh-CN"
              :value="item.name.cn"
              :placeholder="w('chineseName')"
              :aria-label="w('chineseName')"
              :aria-invalid="problem(index, 'cn') ? 'true' : undefined"
              @input="
                editor.edit((draft) =>
                  renameCategory(draft, item.id, 'cn', ($event.target as HTMLInputElement).value),
                )
              "
            />
            <p v-if="problem(index, 'cn')" class="note bad">
              <EditorIcon name="alert" /><span
                >{{ w('chineseName') }}{{ w('colon')
                }}{{ problem(index, 'cn')?.[frame.lang] }}</span
              >
            </p>
          </div>
          <div class="field">
            <input
              class="input"
              lang="en"
              :value="item.name.en"
              :placeholder="w('englishName')"
              :aria-label="w('englishName')"
              :aria-invalid="problem(index, 'en') ? 'true' : undefined"
              @input="
                editor.edit((draft) =>
                  renameCategory(draft, item.id, 'en', ($event.target as HTMLInputElement).value),
                )
              "
              @change="editor.edit((draft) => settleCategoryId(draft, item.id))"
            />
            <p v-if="problem(index, 'en')" class="note bad">
              <EditorIcon name="alert" /><span
                >{{ w('englishName') }}{{ w('colon')
                }}{{ problem(index, 'en')?.[frame.lang] }}</span
              >
            </p>
          </div>
          <span class="small muted">{{ count(item.id) }} {{ w('projectsCount') }}</span>
          <button
            class="iconbtn del"
            type="button"
            :aria-label="w('deleteCategory')"
            @click="remove(item.id)"
          >
            <EditorIcon name="trash" />
          </button>
        </div>
      </div>
      <p v-if="refused" class="note bad" role="alert">
        <EditorIcon name="alert" /><span>{{ w('categoryInUse') }}</span>
      </p>
      <p class="small muted list-note">{{ w('iconsAskDavid') }}</p>
    </main>
  </EditorFrame>
</template>
