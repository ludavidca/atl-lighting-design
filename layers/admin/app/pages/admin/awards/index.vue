<script setup lang="ts">
import {
  addAward,
  awardsByYear,
  deleteBody,
  moveAward,
  readAwards,
  updateBody,
} from '../../../logic/awards'
import { findProject } from '../../../logic/editing'
import { fieldProblems, problemFor } from '../../../logic/publishing'
import { typed, type Side } from '../../../logic/text'
import { useEditorPage } from '../../../services/page'
import { words, type WordKey } from '../../../words'

definePageMeta({ i18n: false, layout: false })

const { editor, frame, signInStep, onFrame, onSignIn } = useEditorPage('awards')
const w = (key: WordKey) => words[key][editor.lang.value]

const file = computed(() => (editor.draft.value ? readAwards(editor.draft.value) : undefined))
const groups = computed(() =>
  awardsByYear(file.value?.awards ?? []).map(({ year, items }) => ({
    year,
    items: items.map((award) => ({ ...award, slug: award.id })),
  })),
)
const bodyOf = (id: string) => file.value?.bodies.find((body) => body.id === id)

function photoOf(award: { image?: Parameters<typeof editor.photoUrl>[0]; projects?: string[] }) {
  const draft = editor.draft.value
  const first = award.projects?.[0]
  const image = award.image ?? (draft && first ? findProject(draft, first)?.cover : undefined)
  return image ? editor.photoUrl(image) : undefined
}

function projectNames(slugs: string[] | undefined): string {
  const draft = editor.draft.value
  if (!draft || !slugs?.length) return w('noProjectLinked')
  return slugs
    .map((slug) => {
      const project = findProject(draft, slug)
      return project?.title[editor.lang.value] || project?.title.en || slug
    })
    .join(w('listJoin'))
}

async function add() {
  const added = editor.editWith((draft) => addAward(draft, new Date().getFullYear()))
  if (added) await navigateTo(`/admin/awards/${added.id}`)
}

const choosing = ref(false)
const inUse = ref<string>()
const found = computed(() => fieldProblems(editor.found.value, 'awards.json'))
const bodyProblems = (index: number) => ({
  en: problemFor(found.value, `bodies.${String(index)}.name.en`),
  cn: problemFor(found.value, `bodies.${String(index)}.name.cn`),
})
function removeBody(id: string) {
  editor.edit((draft) => {
    const next = deleteBody(draft, id)
    inUse.value = next === 'in-use' ? id : undefined
    return next === 'in-use' ? draft : next
  })
}
function closeBodies() {
  choosing.value = false
  inUse.value = undefined
}
</script>

<template>
  <EditorFrame v-bind="frame" v-on="onFrame">
    <template #outside>
      <SignInPanel :step="signInStep" :lang="frame.lang" v-on="onSignIn" />
    </template>
    <main class="narrow">
      <div class="head">
        <div>
          <h1>{{ w('awards') }}</h1>
          <p class="lede">{{ w('awardsHelp') }}</p>
        </div>
        <div class="acts">
          <button class="btn" type="button" @click="choosing = true">
            {{ w('awardingBodies') }}
          </button>
          <button class="btn primary" type="button" @click="add">
            <EditorIcon name="plus" />{{ w('addAward') }}
          </button>
        </div>
      </div>
      <YearSortList
        v-if="groups.length"
        :groups="groups"
        :lang="frame.lang"
        sortable
        unit="awards"
        @move="
          (id, year, index) =>
            year !== null && editor.edit((draft) => moveAward(draft, id, year, index))
        "
      >
        <template #card="{ item }">
          <div class="row award-row">
            <span class="grip" aria-hidden="true"><EditorIcon name="drag" /></span>
            <NuxtLink class="thumb" :to="`/admin/awards/${item.id}`">
              <img
                v-if="photoOf(item)"
                :src="photoOf(item)"
                alt=""
                loading="lazy"
                draggable="false"
              />
              <EditorIcon v-else name="awards" />
            </NuxtLink>
            <NuxtLink class="txt" :to="`/admin/awards/${item.id}`">
              <b>{{ item.name[frame.lang] || w('newAward') }}</b>
              <span
                >{{ bodyOf(item.body)?.name[frame.lang] }} · {{ projectNames(item.projects) }}</span
              >
              <span class="flags">
                <span v-if="item.result === 'shortlisted'" class="muted">{{
                  w('shortlisted')
                }}</span>
                <span class="muted">{{
                  bodyOf(item.body)?.international ? w('shownBoth') : w('shownChinese')
                }}</span>
              </span>
            </NuxtLink>
            <EditorIcon name="right" />
          </div>
        </template>
      </YearSortList>
      <div v-else class="empty">
        <h2>{{ w('noAwards') }}</h2>
        <p>{{ w('noAwardsBody') }}</p>
        <button class="btn primary" type="button" @click="add">
          <EditorIcon name="plus" />{{ w('addAward') }}
        </button>
      </div>
    </main>
    <EditorDialog
      v-if="choosing && file"
      :close="w('close')"
      big
      labelledby="bodies-title"
      @close="closeBodies"
    >
      <h2 id="bodies-title">{{ w('awardingBodies') }}</h2>
      <p>{{ w('internationalHelp') }}</p>
      <div v-for="(body, index) in file.bodies" :key="body.id" class="listedit">
        <div class="grow">
          <BilingualField
            :id="`body-${body.id}`"
            :label="words.bodyName"
            :value="body.name"
            :lang="frame.lang"
            :problems="bodyProblems(index)"
            @update="
              (side: Side, value: string) =>
                editor.edit((draft) =>
                  updateBody(draft, body.id, (item) => ({
                    ...item,
                    name: typed(item.name, side, value),
                  })),
                )
            "
          />
          <button
            class="switch"
            type="button"
            role="switch"
            :aria-checked="body.international"
            @click="
              editor.edit((draft) =>
                updateBody(draft, body.id, (item) => ({
                  ...item,
                  international: !item.international,
                })),
              )
            "
          >
            <i /><span>{{ w('international') }}</span>
          </button>
          <p v-if="inUse === body.id" class="note bad" role="alert">
            <EditorIcon name="alert" /><span>{{ w('bodyInUse') }}</span>
          </p>
        </div>
        <div class="col-acts">
          <button
            class="iconbtn"
            type="button"
            :aria-label="w('deleteBody')"
            @click="removeBody(body.id)"
          >
            <EditorIcon name="trash" />
          </button>
        </div>
      </div>
      <div class="foot">
        <button class="btn primary" type="button" @click="closeBodies">
          {{ w('done') }}
        </button>
      </div>
    </EditorDialog>
  </EditorFrame>
</template>
