<script setup lang="ts">
import type { Image } from '~~/shared/schema/content'
import { rotatedSize } from '~~/shared/schema/photo-sizes'
import {
  EDGES,
  fitted,
  moved,
  onScreen,
  panned,
  resized,
  whole,
  withRatio,
  zoomedAt,
  zoomLimits,
  type Box,
  type Edge,
  type Point,
  type View,
} from '../logic/crop-view'
import { editFrom, focusAt, turned } from '../logic/photo-edit'
import { words, type Lang, type WordKey } from '../words'

type Mode = 'crop' | 'focus'
type Drag =
  | { kind: 'none' }
  | { kind: 'pan'; from: Point; view: View }
  | { kind: 'move' | Edge; from: Point; crop: Box }
  | { kind: 'pinch'; gap: number; mid: Point; view: View }

const props = defineProps<{
  photo: Image
  original: string | undefined
  edited: string | undefined
  lang: Lang
  saving: boolean
  problem?: string
}>()

const emit = defineEmits<{ save: [photo: Image]; close: [] }>()

const w = (key: WordKey) => words[key][props.lang]
const RATIOS: { value: number; label: WordKey }[] = [
  { value: 0, label: 'ratioFree' },
  { value: 3 / 2, label: 'ratio32' },
  { value: 16 / 9, label: 'ratio169' },
]
const STEP = 0.05
const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-STEP, 0],
  ArrowRight: [STEP, 0],
  ArrowUp: [0, -STEP],
  ArrowDown: [0, STEP],
}
const ZOOM_STEP = 1.25
const PAN_STEP = 40
const LEAST = 16

const mode = ref<Mode>('crop')
const ratio = ref(0)
const focus = ref(props.photo.focus)
const rotate = ref(props.photo.rotate)
const size = computed(() =>
  rotatedSize({ width: props.photo.width, height: props.photo.height, rotate: rotate.value }),
)
const crop = ref<Box>(props.photo.crop ?? whole(size.value))
const cropChanged = ref(false)
const stageEl = useTemplateRef<HTMLElement>('stage')
const stage = ref({ width: 0, height: 0 })
const view = ref<View>({ scale: 1, x: 0, y: 0 })
const limits = computed(() => zoomLimits(stage.value, size.value))
const zoomed = computed(() => view.value.scale > limits.value.fit * 1.001)
const mostZoomed = computed(() => view.value.scale >= limits.value.most * 0.999)
const zoomInButton = useTemplateRef<HTMLButtonElement>('zoomIn')
const zoomOutButton = useTemplateRef<HTMLButtonElement>('zoomOut')

const px = (value: number) => `${String(value)}px`
const at = (box: Box) => ({
  left: px(box.x),
  top: px(box.y),
  width: px(box.width),
  height: px(box.height),
})
const photoBox = computed(() => onScreen(whole(size.value), view.value))
const cropBox = computed(() => onScreen(crop.value, view.value))
const REACH = 6
const reachBox = computed(() => ({
  ...cropBox.value,
  x: cropBox.value.x + REACH,
  y: cropBox.value.y + REACH,
}))
const shade = computed(() => {
  const outer = photoBox.value
  const { x, y, width, height } = cropBox.value
  const n = (value: number) => String(Math.round(value * 100) / 100)
  const hole = `M${n(x - outer.x)} ${n(y - outer.y)}h${n(width)}v${n(height)}h${n(-width)}Z`
  return `path(evenodd, 'M0 0H${n(outer.width)}V${n(outer.height)}H0Z${hole}')`
})
const pictureStyle = computed(() => {
  const { width, height } = props.photo
  const { scale } = view.value
  return {
    left: px(photoBox.value.x + ((size.value.width - width) * scale) / 2),
    top: px(photoBox.value.y + ((size.value.height - height) * scale) / 2),
    width: px(width * scale),
    height: px(height * scale),
    transform: `rotate(${String(rotate.value ?? 0)}deg)`,
  }
})

function refit() {
  view.value = fitted(stage.value, size.value)
}

function measure() {
  const el = stageEl.value
  if (!el) return
  const was = stage.value.width > 0 && zoomed.value
  stage.value = { width: el.clientWidth, height: el.clientHeight }
  if (!was) refit()
  else view.value = zoomedAt(view.value, stage.value, size.value, view.value.scale, centre())
}

const centre = () => ({ x: stage.value.width / 2, y: stage.value.height / 2 })

function zoomTo(scale: number, point = centre()) {
  view.value = zoomedAt(view.value, stage.value, size.value, scale, point)
}

async function zoomButton(event: MouseEvent, scale: number, next: 'in' | 'out') {
  const pressed = event.currentTarget
  zoomTo(scale)
  await nextTick()
  const other = next === 'in' ? zoomInButton.value : zoomOutButton.value
  if (pressed instanceof HTMLButtonElement && pressed.disabled) other?.focus()
}

function pointIn(event: { clientX: number; clientY: number }): Point {
  const room = stageEl.value?.getBoundingClientRect()
  return { x: event.clientX - (room?.left ?? 0), y: event.clientY - (room?.top ?? 0) }
}

const pointers = new Map<number, Point>()
let drag: Drag = { kind: 'none' }

function pinch(): { gap: number; mid: Point } {
  const [a, b] = [...pointers.values()]
  if (!a || !b) return { gap: 1, mid: centre() }
  return {
    gap: Math.hypot(a.x - b.x, a.y - b.y) || 1,
    mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
  }
}

function press(event: PointerEvent) {
  if (event.pointerType === 'mouse' && event.button !== 0) return
  const target = event.target as HTMLElement
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  const from = pointIn(event)
  pointers.set(event.pointerId, from)
  if (pointers.size === 2) {
    drag = { kind: 'pinch', ...pinch(), view: view.value }
    return
  }
  if (pointers.size > 2) return
  const edge = target.dataset.edge as Edge | undefined
  if (edge) drag = { kind: edge, from, crop: crop.value }
  else if (zoomed.value) drag = { kind: 'pan', from, view: view.value }
  else if (target.closest('.cropsel')) drag = { kind: 'move', from, crop: crop.value }
}

function slide(event: PointerEvent) {
  if (!pointers.has(event.pointerId)) return
  const point = pointIn(event)
  pointers.set(event.pointerId, point)
  if (drag.kind === 'none') return
  if (drag.kind === 'pinch') {
    const now = pinch()
    const start = drag.view
    const scaled = zoomedAt(
      start,
      stage.value,
      size.value,
      (start.scale * now.gap) / drag.gap,
      drag.mid,
    )
    view.value = panned(scaled, stage.value, size.value, {
      x: now.mid.x - drag.mid.x,
      y: now.mid.y - drag.mid.y,
    })
    return
  }
  const by = { x: point.x - drag.from.x, y: point.y - drag.from.y }
  if (drag.kind === 'pan') {
    view.value = panned(drag.view, stage.value, size.value, by)
    return
  }
  const scale = view.value.scale
  const inPhoto = { x: by.x / scale, y: by.y / scale }
  crop.value =
    drag.kind === 'move'
      ? moved(drag.crop, size.value, inPhoto)
      : resized(drag.crop, size.value, drag.kind, inPhoto, LEAST / scale, ratio.value)
  cropChanged.value = true
}

function release(event: PointerEvent) {
  pointers.delete(event.pointerId)
  drag = { kind: 'none' }
}

function wheel(event: WheelEvent) {
  const speed = event.ctrlKey ? 0.01 : 0.002
  zoomTo(view.value.scale * Math.exp(-event.deltaY * speed), pointIn(event))
}

const PAN_KEYS: Record<string, Point> = {
  ArrowLeft: { x: PAN_STEP, y: 0 },
  ArrowRight: { x: -PAN_STEP, y: 0 },
  ArrowUp: { x: 0, y: PAN_STEP },
  ArrowDown: { x: 0, y: -PAN_STEP },
}
function stageKey(event: KeyboardEvent) {
  if (event.metaKey || event.ctrlKey || event.altKey) return
  const by = PAN_KEYS[event.key]
  if (by) view.value = panned(view.value, stage.value, size.value, by)
  else if (event.key === '+' || event.key === '=') zoomTo(view.value.scale * ZOOM_STEP)
  else if (event.key === '-') zoomTo(view.value.scale / ZOOM_STEP)
  else if (event.key === '0') refit()
  else return
  event.preventDefault()
}

function turn(degrees: number) {
  rotate.value = turned(rotate.value, degrees)
  crop.value = ratio.value
    ? withRatio(whole(size.value), size.value, ratio.value)
    : whole(size.value)
  refit()
  cropChanged.value = true
}

function chooseRatio(value: number) {
  ratio.value = value
  if (value) crop.value = withRatio(crop.value, size.value, value)
  cropChanged.value = true
}

function save() {
  const { id, width, height } = props.photo
  const kept = focus.value && { focus: focus.value }
  emit('save', { id, width, height, ...editFrom(crop.value, rotate.value, props.photo), ...kept })
}

function backToOriginal() {
  rotate.value = undefined
  crop.value = whole(size.value)
  focus.value = undefined
  ratio.value = 0
  cropChanged.value = true
  mode.value = 'crop'
  refit()
}

function setFocus(event: MouseEvent) {
  const box = (event.currentTarget as HTMLElement).querySelector('img')?.getBoundingClientRect()
  if (!box) return
  focus.value = focusAt(
    (event.clientX - box.left) / box.width,
    (event.clientY - box.top) / box.height,
  )
}

function moveFocus(event: KeyboardEvent) {
  const step = KEYS[event.key]
  if (!step) return
  event.preventDefault()
  const at = focus.value ?? { x: 0.5, y: 0.5 }
  focus.value = focusAt(at.x + step[0], at.y + step[1])
}

let observer: ResizeObserver | undefined
watch(
  stageEl,
  (el) => {
    observer?.disconnect()
    if (!el) return
    observer = new ResizeObserver(measure)
    observer.observe(el)
    measure()
  },
  { flush: 'post' },
)
onBeforeUnmount(() => observer?.disconnect())

const focusStyle = computed(() => {
  const { x, y } = focus.value ?? { x: 0.5, y: 0.5 }
  return { left: `${String(x * 100)}%`, top: `${String(y * 100)}%` }
})
const tilePosition = computed(() => {
  const { x, y } = focus.value ?? { x: 0.5, y: 0.5 }
  return { objectPosition: `${String(x * 100)}% ${String(y * 100)}%` }
})
</script>

<template>
  <EditorDialog :close="w('close')" big labelledby="crop-title" @close="emit('close')">
    <h2 id="crop-title">{{ w('cropTitle') }}</h2>
    <div class="seg crop-modes">
      <button type="button" :aria-pressed="mode === 'crop'" @click="mode = 'crop'">
        <EditorIcon name="crop" />{{ w('cropAndTurn') }}
      </button>
      <button type="button" :aria-pressed="mode === 'focus'" @click="mode = 'focus'">
        <EditorIcon name="target" />{{ w('focusPoint') }}
      </button>
    </div>
    <template v-if="mode === 'crop'">
      <div
        class="cropbox"
        :class="{ zoomed }"
        tabindex="0"
        role="application"
        :aria-label="w('cropView')"
        @pointerdown="press"
        @pointermove="slide"
        @pointerup="release"
        @pointercancel="release"
        @wheel.prevent="wheel"
        @keydown="stageKey"
      >
        <div ref="stage" class="cropstage">
          <template v-if="stage.width">
            <div class="cropclip">
              <img
                v-if="original"
                class="croppicture"
                :src="original"
                alt=""
                :style="pictureStyle"
              />
              <div class="cropphoto" :style="{ ...at(photoBox), clipPath: shade }" />
            </div>
            <div class="cropreach">
              <div class="cropsel" :style="at(reachBox)">
                <span v-for="edge in EDGES" :key="edge" :data-edge="edge" />
              </div>
            </div>
          </template>
        </div>
      </div>
      <div class="croptools">
        <div class="seg">
          <button
            v-for="item in RATIOS"
            :key="item.label"
            type="button"
            :aria-pressed="ratio === item.value"
            @click="chooseRatio(item.value)"
          >
            {{ w(item.label) }}
          </button>
        </div>
        <span>
          <button
            ref="zoomOut"
            class="btn"
            type="button"
            :aria-label="w('zoomOut')"
            :title="w('zoomOut')"
            :disabled="!zoomed"
            @click="zoomButton($event, view.scale / ZOOM_STEP, 'in')"
          >
            <EditorIcon name="minus" />
          </button>
          <button
            ref="zoomIn"
            class="btn"
            type="button"
            :aria-label="w('zoomIn')"
            :title="w('zoomIn')"
            :disabled="mostZoomed"
            @click="zoomButton($event, view.scale * ZOOM_STEP, 'out')"
          >
            <EditorIcon name="plus" />
          </button>
          <button
            class="btn"
            type="button"
            :disabled="!zoomed"
            @click="zoomButton($event, limits.fit, 'in')"
          >
            <EditorIcon name="fit" />{{ w('zoomFit') }}
          </button>
          <button class="btn" type="button" @click="turn(-90)">
            <EditorIcon name="turnLeft" />{{ w('turnLeft') }}
          </button>
          <button class="btn" type="button" @click="turn(90)">
            <EditorIcon name="turnRight" />{{ w('turnRight') }}
          </button>
        </span>
      </div>
    </template>
    <template v-else-if="cropChanged">
      <p class="note warn">
        <EditorIcon name="warn" /><span>{{ w('focusAfterCrop') }}</span>
      </p>
    </template>
    <template v-else>
      <p class="small muted">{{ w('focusHelp') }}</p>
      <div class="focuswrap">
        <div
          class="focusbox"
          tabindex="0"
          role="button"
          :aria-label="w('setFocus')"
          @click="setFocus"
          @keydown="moveFocus"
        >
          <span><img v-if="edited" :src="edited" alt="" /><i :style="focusStyle" /></span>
        </div>
        <div class="tileprev">
          <span class="small muted">{{ w('inLists') }}</span>
          <div class="tile-32">
            <img v-if="edited" :src="edited" alt="" :style="tilePosition" />
          </div>
          <span class="small muted">{{ w('onPhones') }}</span>
          <div class="tile-45">
            <img v-if="edited" :src="edited" alt="" :style="tilePosition" />
          </div>
        </div>
      </div>
    </template>
    <p v-if="problem" class="note bad" role="alert">
      <EditorIcon name="alert" /><span>{{ problem }}</span>
    </p>
    <div class="foot">
      <button class="btn quiet left" type="button" @click="backToOriginal">
        <EditorIcon name="undo" />{{ w('backToOriginal') }}
      </button>
      <button class="btn" type="button" @click="emit('close')">{{ w('cancel') }}</button>
      <button class="btn primary" type="button" :disabled="saving" @click="save">
        {{ saving ? w('makingSizes') : w('done') }}
      </button>
    </div>
  </EditorDialog>
</template>
