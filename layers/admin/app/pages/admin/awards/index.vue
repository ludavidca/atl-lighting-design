<script setup lang="ts">
import {
  addAward,
  awardYears,
  moveAward,
  readAwards,
  setInternational,
} from '../../../logic/awards'
import { findProject } from '../../../logic/editing'
import { useEditorPage } from '../../../services/page'
import { words, type WordKey } from '../../../words'

definePageMeta({ i18n: false, layout: false })

const { editor, frame, signInStep, onFrame, onSignIn } = useEditorPage('awards')
const w = (key: WordKey) => words[key][editor.lang.value]

const file = computed(() => (editor.draft.value ? readAwards(editor.draft.value) : undefined))
const groups = computed(() =>
  awardYears(file.value?.awards ?? []).map(({ year, items }) => ({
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
  const draft = editor.draft.value
  if (!draft) return
  const added = addAward(draft, new Date().getFullYear())
  editor.draft.value = added.draft
  await navigateTo(`/admin/awards/${added.id}`)
}

const choosing = ref(false)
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
            {{ w('whichInternational') }}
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
    <div v-if="choosing && file" class="scrim" @click.self="choosing = false">
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="intl-title">
        <button class="iconbtn x" type="button" :aria-label="w('close')" @click="choosing = false">
          <EditorIcon name="close" />
        </button>
        <h2 id="intl-title">{{ w('whichInternational') }}</h2>
        <p>{{ w('internationalHelp') }}</p>
        <div class="menu-list">
          <button
            v-for="body in file.bodies"
            :key="body.id"
            class="switch"
            type="button"
            role="switch"
            :aria-checked="body.international"
            @click="editor.edit((draft) => setInternational(draft, body.id, !body.international))"
          >
            <i /><span>{{ body.name[frame.lang] }}</span>
          </button>
        </div>
        <div class="foot">
          <button class="btn primary" type="button" @click="choosing = false">
            {{ w('done') }}
          </button>
        </div>
      </div>
    </div>
  </EditorFrame>
</template>
