<script setup lang="ts">
import { previewFor, type BrowseItem, type Preview, type SearchGroup } from '~/composables/search'
import { layerIn, layerOut, photoIn, riseIn } from '~/composables/searchMotion'
import type { IndexStatus } from '~/composables/useSearch'
import { preparePhoto } from '~/composables/usePhotos'

const props = defineProps<{
  open: boolean
  status: IndexStatus
  groups: SearchGroup[]
  note: string | undefined
  count: string | undefined
  browse: BrowseItem[]
  previews: Preview[]
}>()
const query = defineModel<string>('query', { required: true })
const emit = defineEmits<{ open: []; close: []; choose: [to: string] }>()

const button = useTemplateRef<HTMLButtonElement>('button')
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const input = useTemplateRef<HTMLInputElement>('input')
const results = useTemplateRef<HTMLElement>('results')
const bar = useTemplateRef<HTMLElement>('bar')
const photos = useTemplateRef<HTMLElement>('photos')
const caption = useTemplateRef<HTMLElement>('caption')
const selected = ref(-1)
const instant = ref(false)
const id = useId()

const keys = computed(() => [
  ...props.browse.map((item) => item.key),
  ...props.groups.flatMap((group) => group.rows.map((row) => row.key)),
])
const PHOTO_SIZES = '(min-width: 1024px) max(53vw, 160vh), 100vw'
const highlight = computed(() => keys.value[selected.value])
const wanted = computed(() => previewFor(props.previews, highlight.value))
const shown = shallowRef(wanted.value)
const shownFor = ref(highlight.value)
let loading = 0
function showNow() {
  loading++
  shown.value = wanted.value
  shownFor.value = highlight.value
}
watch(wanted, async (next) => {
  const ticket = ++loading
  const forKey = highlight.value
  if (next && shown.value) await preparePhoto(next.image, PHOTO_SIZES).catch(() => undefined)
  if (ticket !== loading) return
  shown.value = next
  shownFor.value = forKey
})
const top = computed(() => props.previews[0])
const isTop = computed(
  () =>
    shown.value?.key === top.value?.key &&
    (shownFor.value === undefined || shownFor.value === top.value?.key),
)

const HOVER_INTENT = 120
const AIMING = 400
let pointer = ''
let intent: { key: string; timer: ReturnType<typeof setTimeout> } | undefined
function point(event: PointerEvent, key: string) {
  if (event.pointerType === 'touch' || (event.movementX === 0 && event.movementY === 0)) return
  const at = `${String(event.clientX)},${String(event.clientY)}`
  if (at === pointer) return
  pointer = at
  if (keys.value[selected.value] === key) {
    unpoint()
    return
  }
  const aiming = event.movementX > 0
  if (intent?.key === key && !aiming) return
  unpoint()
  intent = {
    key,
    timer: setTimeout(
      () => {
        intent = undefined
        selected.value = keys.value.indexOf(key)
      },
      aiming ? AIMING : HOVER_INTENT,
    ),
  }
}
function unpoint() {
  if (intent) clearTimeout(intent.timer)
  intent = undefined
}
const link = (key: string | undefined) =>
  key ? results.value?.querySelector<HTMLAnchorElement>(`a[data-row="${key}"]`) : undefined

let away: 'no' | 'pointer' | 'keyboard' = 'no'

function go(event: MouseEvent, to: string) {
  const link = event.currentTarget
  if (link instanceof HTMLAnchorElement && link.pathname !== location.pathname)
    away = event.detail ? 'pointer' : 'keyboard'
  emit('choose', to)
}

let fading: Animation | undefined

const contentParts = () => [
  ...(results.value?.querySelectorAll(':scope > .column > .waiting, [role="listbox"] > section') ??
    []),
]

function reveal() {
  if (!dialog.value || !bar.value) return
  layerIn(dialog.value)
  riseIn([bar.value, ...contentParts()], 0, 160)
  photoIn(photos.value, caption.value)
}

function shut() {
  dialog.value?.close()
  // WebKit checks focusability against the layout from before the dialog left the top layer
  button.value?.getBoundingClientRect()
  if (away === 'no') button.value?.focus()
  else if (away === 'pointer') button.value?.blur()
  else document.querySelector<HTMLElement>('#main')?.focus({ preventScroll: true })
}

watch(
  () => props.open,
  async (open) => {
    fading?.cancel()
    fading = undefined
    if (open && !dialog.value?.open) {
      away = 'no'
      pointer = ''
      unpoint()
      dialog.value?.showModal()
      input.value?.focus()
      await nextTick()
      instant.value = true
      showNow()
      await nextTick()
      instant.value = false
      reveal()
    } else if (!open && dialog.value?.open) {
      if (away === 'no') fading = layerOut(dialog.value, shut)
      else shut()
    }
  },
)
watch(
  () => props.status,
  async (now, before) => {
    if (!props.open || before !== 'loading' || now !== 'ready') return
    await nextTick()
    riseIn(contentParts(), 1, 160)
    photoIn(photos.value, caption.value)
  },
)
watch([query, () => props.groups, () => props.browse], () => {
  selected.value = -1
  unpoint()
})

function move(step: number) {
  const count = keys.value.length
  if (!count) return
  unpoint()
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
          <div ref="bar" class="bar">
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
                @pointermove="point($event, row.key)"
                @pointerleave="unpoint"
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
          <figure
            v-if="shown"
            class="preview"
            :class="shown.kind"
            :aria-hidden="shown.kind === 'result' || undefined"
          >
            <div ref="photos" class="photos">
              <Transition name="swap" :css="!instant">
                <AppImage
                  :key="shown.key"
                  class="photo"
                  :image="shown.image"
                  alt=""
                  fill
                  :sizes="PHOTO_SIZES"
                />
              </Transition>
            </div>
            <figcaption ref="caption">
              <Transition name="cap" :css="!instant">
                <div :key="shown.key" class="cap">
                  <span v-if="shown.kind === 'featured'" class="kicker">
                    {{ $t('search.featured') }}
                  </span>
                  <span v-else-if="isTop" class="kicker">{{ $t('search.top') }}</span>
                  <span class="title">{{ shown.title }}</span>
                  <span class="line">{{ shown.line }}</span>
                  <NuxtLink
                    class="open"
                    :to="shown.to"
                    :tabindex="shown.kind === 'result' ? -1 : undefined"
                    :aria-label="
                      shown.kind === 'featured'
                        ? $t('search.openFeatured', { title: shown.title })
                        : undefined
                    "
                    @click="go($event, shown.to)"
                  >
                    {{ $t('search.openProject') }}<i class="arrow" />
                  </NuxtLink>
                </div>
              </Transition>
            </figcaption>
          </figure>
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
  margin: 0 -14px;
  color: var(--search-ink, var(--ink-nav));
  filter: drop-shadow(0 1px 3px rgb(0 0 0 / 0.8));
  transition: color 0.2s var(--soft);
}

.search-button svg {
  width: 15px;
  height: 15px;
  translate: 0 -1.2px;
}

.search-button svg:lang(zh) {
  translate: none;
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
}

.search-layer::backdrop {
  background: none;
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

.preview {
  margin: 0;
}

.photos {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  background: var(--bg);
}

.swap-enter-active {
  z-index: 1;
  transition: opacity var(--change) var(--soft);
}

.swap-leave-active {
  transition: visibility var(--change);
}

.swap-enter-from {
  opacity: 0;
}

.swap-leave-to {
  visibility: hidden;
}

.cap-enter-active {
  transition: opacity var(--change) var(--out) var(--quick);
}

.cap-leave-active {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  transition: opacity var(--quick) var(--soft);
}

.cap-enter-from,
.cap-leave-to {
  opacity: 0;
}

figcaption .kicker {
  display: block;
  margin-bottom: 10px;
  color: var(--ink-3);
}

figcaption .title {
  display: block;
  color: var(--ink);
  font-family: var(--f-display);
  line-height: 1.15;
  text-wrap: balance;
}

figcaption .line {
  display: block;
  margin-top: 6px;
  color: var(--ink-2);
  font-size: var(--fs-small);
}

.open {
  display: inline-block;
  margin-left: -4px;
  padding: 0 4px;
  margin-top: var(--s2);
  line-height: 44px;
  color: var(--ink-2);
  font-size: var(--fs-small);
  text-decoration: underline;
  text-decoration-color: #3a3833;
  text-underline-offset: 6px;
  transition:
    color 0.2s var(--soft),
    text-decoration-color 0.2s var(--soft);
}

.arrow {
  font-style: normal;
}

.arrow::before {
  content: '\00a0\2192';
}

.open:hover {
  color: var(--hi);
  text-decoration-color: currentColor;
}

@media (min-width: 1024px) {
  .column,
  .results {
    width: max(47%, 560px);
    max-width: none;
  }

  .results .column {
    width: auto;
  }

  .bar input {
    font-size: clamp(26px, 2.2vw, 32px);
  }

  .preview {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    left: max(47%, 560px);
  }

  .photos {
    position: absolute;
    inset: 0;
  }

  .preview::after {
    position: absolute;
    z-index: 1;
    inset: 0;
    background:
      linear-gradient(90deg, var(--bg), rgb(11 11 13 / 0.55) 14%, rgb(11 11 13 / 0) 34%),
      linear-gradient(0deg, rgb(11 11 13 / 0.85), rgb(11 11 13 / 0) 42%);
    content: '';
  }

  figcaption {
    position: absolute;
    z-index: 2;
    right: var(--pad);
    bottom: 56px;
    left: clamp(48px, 6vw, 96px);
  }

  figcaption .title {
    font-size: clamp(30px, 2.8vw, 44px);
  }
}

@media (max-width: 1023px) {
  .results .column {
    display: flex;
    flex-direction: column;
  }

  .results {
    container-type: inline-size;
  }

  .preview {
    position: relative;
    width: 100cqw;
    margin: 0 0 var(--s5) calc(var(--pad) * -1);
  }

  .preview.result {
    order: -1;
  }

  .preview.featured {
    order: 1;
    margin-top: var(--s5);
  }

  .photos {
    height: min(62.5vw, 34vh);
  }

  figcaption {
    padding: var(--s3) var(--pad) 0;
  }

  .cap-leave-active {
    right: var(--pad);
    left: var(--pad);
  }

  figcaption .title {
    font-size: 24px;
  }

  .open::after {
    position: absolute;
    inset: 0;
    content: '';
  }
}

@media (max-width: 760px) and (max-height: 610px),
  (min-width: 761px) and (max-width: 1023px) and (max-height: 690px) {
  .preview {
    display: none;
  }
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

  .search-button svg {
    width: 18px;
    height: 18px;
    translate: none;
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
    font-size: min(17px, 4.4vw);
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
  .waiting {
    animation: none;
  }

  .swap-enter-active,
  .swap-leave-active,
  .cap-enter-active,
  .cap-leave-active {
    transition: none;
  }
}
</style>
