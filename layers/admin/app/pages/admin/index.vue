<script setup lang="ts">
import type { CardView } from '../../components/ProjectCard.vue'
import { listCategories } from '../../logic/categories'
import {
  addProject,
  findProjects,
  listProjects,
  missingLanguage,
  moveProject,
  projectState,
  yearGroups,
  type ProjectFile,
} from '../../logic/editing'
import { readContentFile } from '../../logic/draft'
import { useEditorPage } from '../../services/page'
import { words, type WordKey } from '../../words'

definePageMeta({ i18n: false, layout: false })
useHead({ meta: [{ name: 'robots', content: 'noindex' }] })

const { editor, frame, signInStep, onFrame, onSignIn } = useEditorPage('projects')
const w = (key: WordKey) => words[key][editor.lang.value]

const route = useRoute()
const category = ref<string | null>(
  typeof route.query.category === 'string' ? route.query.category : null,
)
const query = ref('')
const hint = ref(true)

const categories = computed(() => (editor.draft.value ? listCategories(editor.draft.value) : []))
const sortable = computed(() => !category.value && !query.value.trim())

function card(project: ProjectFile): CardView {
  const lang = editor.lang.value
  const draft = editor.draft.value
  const other = lang === 'cn' ? 'en' : 'cn'
  const name = categories.value.find((item) => item.id === project.category)?.name[lang]
  return {
    slug: project.slug,
    to: `/admin/projects/${project.slug}`,
    title: project.title[lang] || project.title[other] || w('untitledProject'),
    detail: [name, project.location[lang]].filter(Boolean).join(' · '),
    cover: project.cover && editor.photoUrl(project.cover),
    hidden: project.hidden ?? false,
    state: draft ? projectState(draft, project.slug) : 'live',
    missing: missingLanguage(project),
    machine: (project.machineTranslated ?? []).length > 0,
  }
}

const groups = computed(() => {
  const draft = editor.draft.value
  if (!draft) return []
  const shown = findProjects(listProjects(draft), category.value, query.value)
  return yearGroups(shown, readContentFile(draft, 'order.json') ?? {}).map(
    ({ year, projects }) => ({ year, items: projects.map(card) }),
  )
})
const empty = computed(() =>
  editor.draft.value ? listProjects(editor.draft.value).length === 0 : false,
)

function move(slug: string, year: number | null, index: number) {
  editor.edit((draft) => moveProject(draft, slug, year, index))
}

async function add() {
  const draft = editor.draft.value
  const first = categories.value[0]
  if (!draft || !first) return
  const added = addProject(draft, category.value ?? first.id)
  editor.draft.value = added.draft
  await navigateTo(`/admin/projects/${added.slug}`)
}
</script>

<template>
  <EditorFrame v-bind="frame" v-on="onFrame">
    <template #outside>
      <SignInPanel :step="signInStep" :lang="frame.lang" v-on="onSignIn" />
    </template>
    <main>
      <div class="head">
        <div>
          <h1>{{ w('projects') }}</h1>
        </div>
        <div class="acts">
          <NuxtLink class="btn" to="/admin/categories"
            ><EditorIcon name="tag" />{{ w('manageCategories') }}</NuxtLink
          >
          <button class="btn primary" type="button" :disabled="!categories.length" @click="add">
            <EditorIcon name="plus" />{{ w('addProject') }}
          </button>
        </div>
      </div>
      <div v-if="hint" class="hint">
        <EditorIcon name="drag" /><span>{{ w('orderHint') }}</span>
        <button class="iconbtn" type="button" :aria-label="w('dismiss')" @click="hint = false">
          <EditorIcon name="close" />
        </button>
      </div>
      <div class="toolbar">
        <div class="seg" role="group" :aria-label="w('filterByCategory')">
          <button type="button" :aria-pressed="category === null" @click="category = null">
            {{ w('all') }}
          </button>
          <button
            v-for="item in categories"
            :key="item.id"
            type="button"
            :aria-pressed="category === item.id"
            @click="category = item.id"
          >
            {{ item.name[frame.lang] || item.name[frame.lang === 'cn' ? 'en' : 'cn'] }}
          </button>
        </div>
        <label class="search">
          <EditorIcon name="search" />
          <span class="sr">{{ w('searchProjects') }}</span>
          <input v-model="query" type="search" :placeholder="w('searchPlaceholder')" />
        </label>
      </div>
      <p v-if="!sortable" class="small muted list-note">{{ w('showAllToOrder') }}</p>
      <div v-if="empty" class="empty">
        <h2>{{ w('noProjects') }}</h2>
        <p>{{ w('noProjectsBody') }}</p>
        <button class="btn primary" type="button" :disabled="!categories.length" @click="add">
          <EditorIcon name="plus" />{{ w('addProject') }}
        </button>
      </div>
      <div v-else-if="!groups.length" class="empty">
        <h2>{{ w('nothingFound') }}</h2>
        <p>{{ w('nothingFoundBody') }}</p>
        <button class="btn" type="button" @click="((category = null), (query = ''))">
          {{ w('showAll') }}
        </button>
      </div>
      <YearSortList v-else :groups="groups" :lang="frame.lang" :sortable="sortable" @move="move">
        <template #card="{ item }">
          <ProjectCard :card="item" :lang="frame.lang" />
        </template>
      </YearSortList>
    </main>
  </EditorFrame>
</template>
