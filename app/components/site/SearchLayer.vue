<script setup lang="ts">
import type { BrowseItem, SearchGroup } from '~/composables/search'
import type { IndexStatus } from '~/composables/useSearch'

const props = defineProps<{
  open: boolean
  status: IndexStatus
  groups: SearchGroup[]
  note: string | undefined
  count: string | undefined
  browse: BrowseItem[]
}>()
const query = defineModel<string>('query', { required: true })
const emit = defineEmits<{ open: []; close: []; choose: [to: string] }>()

const button = useTemplateRef<HTMLButtonElement>('button')
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const input = useTemplateRef<HTMLInputElement>('input')
const results = useTemplateRef<HTMLElement>('results')
const selected = ref(-1)
const id = useId()

const keys = computed(() => [
  ...props.browse.map((item) => item.key),
  ...props.groups.flatMap((group) => group.rows.map((row) => row.key)),
])
const link = (key: string | undefined) =>
  key ? results.value?.querySelector<HTMLAnchorElement>(`a[data-row="${key}"]`) : undefined

let away: 'no' | 'pointer' | 'keyboard' = 'no'

function go(event: MouseEvent, to: string) {
  const link = event.currentTarget
  if (link instanceof HTMLAnchorElement && link.pathname !== location.pathname)
    away = event.detail ? 'pointer' : 'keyboard'
  emit('choose', to)
}

watch(
  () => props.open,
  (open) => {
    if (open && !dialog.value?.open) {
      away = 'no'
      dialog.value?.showModal()
      input.value?.focus()
    } else if (!open && dialog.value?.open) {
      dialog.value.close()
      // WebKit checks focusability against the layout from before the dialog left the top layer
      button.value?.getBoundingClientRect()
      if (away === 'no') button.value?.focus()
      else if (away === 'pointer') button.value?.blur()
      else document.querySelector<HTMLElement>('#main')?.focus({ preventScroll: true })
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
const optionId = (key: string | undefined) => key && `${id}-${key}`

// WebKit ends a composition before its Enter keydown, which only keyCode 229 still marks
const composing = (event: { isComposing: boolean; keyCode: number }) =>
  event.isComposing || event.keyCode === 229

function onKeydown(event: KeyboardEvent) {
  if (composing(event)) return
  if (event.key === 'ArrowDown') move(1)
  else if (event.key === 'ArrowUp') move(-1)
  else if (event.key === 'Enter') choose()
  else return
  event.preventDefault()
}
</script>

<template>
  <button
    ref="button"
    type="button"
    class="search-button"
    :aria-label="$t('search.label')"
    @click="emit('open')"
  >
    <SearchIcon />
  </button>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="search-layer"
      :aria-label="$t('search.label')"
      @cancel.prevent="emit('close')"
    >
      <div class="top">
        <div class="column">
          <div class="bar">
            <SearchIcon />
            <input
              ref="input"
              v-model="query"
              type="search"
              :placeholder="$t('search.placeholder')"
              :aria-label="$t('search.label')"
              autocomplete="off"
              spellcheck="false"
              enterkeyhint="go"
              role="combobox"
              aria-autocomplete="list"
              aria-haspopup="listbox"
              :aria-expanded="keys.length > 0"
              :aria-controls="`${id}-list`"
              :aria-activedescendant="optionId(keys[selected])"
              @keydown="onKeydown"
            />
            <button type="button" class="close" @click="emit('close')">
              {{ $t('search.closeLayer') }}
            </button>
          </div>
        </div>
      </div>
      <div ref="results" class="results">
        <div class="column">
          <p role="status" :class="status === 'ready' && !note ? 'sr-only' : 'note'">
            {{ status === 'ready' ? (note ?? count) : $t(`search.${status}`) }}
          </p>
          <template v-if="status === 'loading'">
            <div v-for="n in 3" :key="n" class="waiting"><span /><em /></div>
          </template>
          <div :id="`${id}-list`" role="listbox" :aria-label="$t('search.label')">
            <section v-if="browse.length" role="group" :aria-labelledby="`${id}-browse`">
              <h2 :id="`${id}-browse`" role="presentation" class="kicker heading">
                {{ $t('search.browse') }}
              </h2>
              <div class="categories" role="presentation">
                <NuxtLink
                  v-for="item in browse"
                  :id="optionId(item.key)"
                  :key="item.key"
                  :to="item.to"
                  role="option"
                  :aria-selected="isSelected(item.key)"
                  :data-row="item.key"
                  :class="{ selected: isSelected(item.key) }"
                  @click="go($event, item.to)"
                >
                  {{ item.name }}
                </NuxtLink>
              </div>
            </section>
            <section
              v-for="group in groups"
              :key="group.key"
              role="group"
              :aria-labelledby="`${id}-${group.key}`"
            >
              <h2 :id="`${id}-${group.key}`" role="presentation" class="kicker heading">
                {{ group.title }}
              </h2>
              <NuxtLink
                v-for="row in group.rows"
                :id="optionId(row.key)"
                :key="row.key"
                :to="row.to"
                role="option"
                :aria-selected="isSelected(row.key)"
                class="row"
                :class="{ selected: isSelected(row.key) }"
                :data-row="row.key"
                @click="go($event, row.to)"
              >
                <AppImage v-if="row.image" class="thumb" :image="row.image" alt="" sizes="96px" />
                <span class="words">
                  <b><MatchedText :pieces="row.name" /></b>
                  <small><MatchedText :pieces="row.meta" /></small>
                </span>
                <i aria-hidden="true" />
              </NuxtLink>
            </section>
          </div>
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
  animation: search-in 0.2s ease;
}

.search-layer::backdrop {
  background: none;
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
  line-height: 1.6;
}

section:first-of-type > .heading {
  margin-top: 0;
}

.row {
  display: flex;
  align-items: center;
  gap: var(--s4);
  margin: 0 -12px;
  padding: var(--s2) 12px;
  color: var(--ink);
}

.row:hover,
.row:focus-visible,
.row.selected {
  background: var(--surface);
}

:is(.row, .categories a).selected {
  outline: 2px solid var(--ink);
  outline-offset: -2px;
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

.words :deep(mark) {
  background: none;
  color: var(--hi);
  font-weight: 600;
}

.words b :deep(mark) {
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
    color: var(--ink);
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
