<script setup lang="ts">
import type { BrowseItem, SearchGroup } from '~/composables/search'
import type { IndexStatus } from '~/composables/useSearch'

const props = defineProps<{
  open: boolean
  status: IndexStatus
  groups: SearchGroup[]
  note: string | undefined
  browse: BrowseItem[]
}>()
const query = defineModel<string>('query', { required: true })
const emit = defineEmits<{ open: []; close: [] }>()

const button = useTemplateRef<HTMLButtonElement>('button')
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const input = useTemplateRef<HTMLInputElement>('input')
const results = useTemplateRef<HTMLElement>('results')
const selected = ref(-1)

const keys = computed(() => [
  ...props.browse.map((item) => item.key),
  ...props.groups.flatMap((group) => group.rows.map((row) => row.key)),
])
const link = (key: string | undefined) =>
  key ? results.value?.querySelector<HTMLAnchorElement>(`a[data-row="${key}"]`) : undefined

watch(
  () => props.open,
  (open) => {
    if (open && !dialog.value?.open) {
      dialog.value?.showModal()
      input.value?.focus()
    } else if (!open && dialog.value?.open) {
      dialog.value.close()
      // WebKit checks focusability against the layout from before the dialog left the top layer
      button.value?.getBoundingClientRect()
      button.value?.focus()
    }
  },
)
watch([query, () => props.groups, () => props.browse], () => (selected.value = -1))

function move(step: number) {
  const count = keys.value.length
  if (!count) return
  selected.value = (selected.value + step + count) % count
  link(keys.value[selected.value])?.scrollIntoView({ block: 'nearest' })
}

function choose() {
  link(keys.value[Math.max(0, selected.value)])?.click()
}

const isSelected = (key: string) => keys.value[selected.value] === key
</script>

<template>
  <button
    ref="button"
    type="button"
    class="search-button"
    :aria-label="$t('search.label')"
    @click="emit('open')"
  >
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      aria-hidden="true"
    >
      <circle cx="7.5" cy="7.5" r="5.75" />
      <path d="M11.8 11.8L16.5 16.5" />
    </svg>
  </button>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="search-layer"
      :aria-label="$t('search.label')"
      @cancel.prevent="emit('close')"
      @keydown.down.prevent="move(1)"
      @keydown.up.prevent="move(-1)"
    >
      <div class="top">
        <div class="column">
          <div class="bar">
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              aria-hidden="true"
            >
              <circle cx="7.5" cy="7.5" r="5.75" />
              <path d="M11.8 11.8L16.5 16.5" />
            </svg>
            <input
              ref="input"
              v-model="query"
              type="search"
              :placeholder="$t('search.placeholder')"
              :aria-label="$t('search.label')"
              autocomplete="off"
              spellcheck="false"
              enterkeyhint="go"
              @keydown.enter.prevent="choose"
            />
            <button type="button" class="close" @click="emit('close')">
              {{ $t('search.closeLayer') }}
            </button>
          </div>
        </div>
      </div>
      <div ref="results" class="results">
        <div class="column" aria-live="polite">
          <template v-if="status === 'loading'">
            <p class="note">{{ $t('search.loading') }}</p>
            <div v-for="n in 3" :key="n" class="waiting"><span /><em /></div>
          </template>
          <p v-else-if="status === 'failed'" class="note">{{ $t('search.failed') }}</p>
          <template v-else>
            <p v-if="note" class="note">{{ note }}</p>
            <section v-if="browse.length">
              <h2 class="kicker heading">{{ $t('search.browse') }}</h2>
              <div class="categories">
                <NuxtLink
                  v-for="item in browse"
                  :key="item.key"
                  :to="item.to"
                  :data-row="item.key"
                  :class="{ selected: isSelected(item.key) }"
                >
                  {{ item.name }}
                </NuxtLink>
              </div>
            </section>
            <section v-for="group in groups" :key="group.key">
              <h2 class="kicker heading">{{ group.title }}</h2>
              <NuxtLink
                v-for="row in group.rows"
                :key="row.key"
                :to="row.to"
                class="row"
                :class="{ selected: isSelected(row.key) }"
                :data-row="row.key"
              >
                <AppImage v-if="row.image" class="thumb" :image="row.image" alt="" sizes="96px" />
                <span class="words">
                  <b
                    ><template v-for="(piece, n) in row.name" :key="n"
                      ><mark v-if="piece.hit">{{ piece.text }}</mark
                      ><template v-else>{{ piece.text }}</template></template
                    ></b
                  >
                  <small
                    ><template v-for="(piece, n) in row.meta" :key="n"
                      ><mark v-if="piece.hit">{{ piece.text }}</mark
                      ><template v-else>{{ piece.text }}</template></template
                    ></small
                  >
                </span>
                <i aria-hidden="true" />
              </NuxtLink>
            </section>
          </template>
        </div>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.search-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin: 0 -12px;
  color: var(--ink-nav);
  filter: drop-shadow(0 1px 3px rgb(0 0 0 / 0.8));
  transition: color 0.2s var(--soft);
}

.search-button:hover {
  color: var(--hi);
  transition-duration: var(--quick);
}

.search-layer {
  position: fixed;
  inset: 0;
  width: 100%;
  max-width: none;
  height: 100%;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: var(--bg);
  color: var(--ink);
  font-size: var(--fs-body);
}

.search-layer[open] {
  display: flex;
  flex-direction: column;
  animation: search-in 0.2s ease both;
}

.search-layer::backdrop {
  background: var(--bg);
}

@keyframes search-in {
  from {
    opacity: 0;
  }
}

.column {
  width: 100%;
  max-width: calc(880px + var(--pad) * 2);
  padding: 0 var(--pad);
}

.top {
  flex: none;
  padding-top: var(--s7);
}

.bar {
  display: flex;
  align-items: center;
  gap: var(--s3);
  border-bottom: 1px solid #3a3833;
  color: var(--ink-3);
}

.bar:focus-within {
  border-bottom-color: var(--ink);
}

.bar input {
  flex: 1;
  min-width: 0;
  height: 64px;
  padding: 0;
  border: 0;
  outline: 0;
  background: none;
  color: var(--ink);
  font-family: var(--f-display);
  font-size: var(--fs-head);
  caret-color: var(--red);
  appearance: none;
}

.bar input::-webkit-search-cancel-button {
  display: none;
}

.bar input::placeholder {
  color: var(--ink-3);
}

.close {
  flex: none;
  min-width: 44px;
  height: 44px;
  color: var(--ink-3);
  font-size: var(--fs-small);
  text-align: right;
}

.close:hover {
  color: var(--hi);
}

.results {
  flex: 1;
  min-height: 0;
  padding: var(--s5) 0 var(--s7);
  overflow-y: auto;
  scrollbar-width: thin;
}

.note {
  margin: 0 0 var(--s5);
  color: var(--ink-2);
}

.heading {
  display: block;
  margin: var(--s5) 0 var(--s2);
  font-family: var(--f-text);
  line-height: 1.4;
}

section:first-of-type > .heading,
.note + section > .heading {
  margin-top: 0;
}

.row {
  display: flex;
  align-items: center;
  gap: var(--s4);
  width: 100%;
  padding: var(--s2) 0;
  color: var(--ink);
}

.row:hover,
.row:focus-visible,
.row.selected {
  background: var(--surface);
  box-shadow:
    -12px 0 0 var(--surface),
    12px 0 0 var(--surface);
  outline: none;
}

.thumb {
  flex: none;
  width: 96px;
  height: 64px;
}

.words {
  display: block;
  flex: 1;
  min-width: 0;
}

.words b {
  display: block;
  color: #a39e95;
  font-family: var(--f-display);
  font-size: var(--fs-name);
  font-weight: 400;
  line-height: 1.3;
  text-wrap: balance;
}

.words small {
  display: block;
  margin-top: 2px;
  color: var(--ink-3);
  font-size: var(--fs-small);
  line-height: 1.5;
}

mark {
  background: none;
  color: var(--hi);
  font-weight: 600;
}

.words b mark {
  color: #fff;
  font-weight: 400;
}

.row i {
  flex: none;
  width: 8px;
  height: 8px;
  margin-right: 4px;
  border-top: 1.5px solid var(--ink-3);
  border-right: 1.5px solid var(--ink-3);
  transform: rotate(45deg);
}

.categories {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

.categories a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: var(--ink-2);
  font-family: var(--f-display);
  font-size: var(--fs-name);
}

.categories a:hover,
.categories a:focus-visible,
.categories a.selected {
  color: var(--hi);
}

.waiting {
  display: flex;
  gap: var(--s4);
  padding: var(--s2) 0;
  animation: breathe 1.4s ease-in-out infinite;
}

.waiting span {
  display: block;
  width: 96px;
  height: 64px;
  background: #1b1b1e;
}

.waiting em {
  display: block;
  width: 44%;
  height: 12px;
  margin-top: 18px;
  background: #1b1b1e;
}

@keyframes breathe {
  50% {
    opacity: 0.45;
  }
}

@media (max-width: 760px) {
  .search-button {
    margin-right: 0;
  }

  .top {
    padding-top: var(--s3);
  }

  .bar {
    gap: 12px;
  }

  .bar input {
    height: 52px;
    font-size: 22px;
  }

  .bar input::placeholder {
    font-size: 17px;
  }

  .row {
    gap: 12px;
  }

  .thumb,
  .waiting span {
    width: 72px;
    height: 48px;
  }

  .words b {
    font-size: 17px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .search-layer[open],
  .waiting {
    animation: none;
  }
}
</style>
