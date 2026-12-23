<script setup lang="ts">
import Cropper from 'cropperjs'
import 'cropperjs/dist/cropper.css'
import type { Image } from '~~/shared/schema/content'
import type { Edit } from '~~/shared/schema/photos'
import { focusAt, fromCropper, toCropper } from '../logic/photo-edit'
import { words, type Lang, type WordKey } from '../words'

type Mode = 'crop' | 'focus'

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

const mode = ref<Mode>('crop')
const ratio = ref(0)
const focus = ref(props.photo.focus)
const box = ref<Edit>({
  rotate: props.photo.rotate,
  crop: props.photo.crop,
})
const cropChanged = ref(false)
const picture = useTemplateRef<HTMLImageElement>('picture')
let cropper: Cropper | undefined

const shape = ref<number>()
const boxStyle = computed(() =>
  shape.value === undefined
    ? undefined
    : {
        aspectRatio: String(shape.value),
        height: 'auto',
        width: `min(100%, calc(var(--crop-h) * ${String(shape.value)}))`,
      },
)

function start() {
  const img = picture.value
  if (!img || cropper) return
  if (shape.value === undefined && img.naturalWidth && img.naturalHeight) {
    shape.value = img.naturalWidth / img.naturalHeight
    void nextTick(start)
    return
  }
  const { crop, rotate } = box.value
  cropper = new Cropper(img, {
    viewMode: 1,
    dragMode: 'none',
    autoCropArea: 1,
    background: false,
    zoomOnWheel: false,
    zoomOnTouch: false,
    toggleDragModeOnDblclick: false,
    checkOrientation: false,
    checkCrossOrigin: false,
    ready() {
      if (!cropper) return
      if (rotate) cropper.rotateTo(rotate)
      if (crop) cropper.setData(toCropper(crop, props.photo, img.naturalWidth))
    },
    cropend() {
      cropChanged.value = true
    },
  })
}

function stop() {
  cropper?.destroy()
  cropper = undefined
}

function turn(degrees: number) {
  cropper?.rotate(degrees)
  cropper?.setCropBoxData(cropper.getCanvasData())
  cropChanged.value = true
}

function chooseRatio(value: number) {
  ratio.value = value
  cropper?.setAspectRatio(value || NaN)
  cropChanged.value = true
}

function cropped(): Edit {
  const img = picture.value
  if (!cropper || !img) return box.value
  return fromCropper(cropper.getData(true), props.photo, img.naturalWidth)
}

function save() {
  const { id, width, height } = props.photo
  const kept = focus.value && { focus: focus.value }
  emit('save', { id, width, height, ...cropped(), ...kept })
}

function leaveCrop() {
  box.value = cropped()
  stop()
  mode.value = 'focus'
}

function backToOriginal() {
  box.value = {}
  focus.value = undefined
  ratio.value = 0
  cropChanged.value = true
  stop()
  mode.value = 'crop'
  void nextTick(start)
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

watch(mode, async (next) => {
  if (next === 'focus') return
  await nextTick()
  start()
})

onBeforeUnmount(stop)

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
      <button type="button" :aria-pressed="mode === 'focus'" @click="leaveCrop">
        <EditorIcon name="target" />{{ w('focusPoint') }}
      </button>
    </div>
    <template v-if="mode === 'crop'">
      <div class="cropbox" :style="boxStyle">
        <img v-if="original" ref="picture" :src="original" alt="" @load="start" />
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
          <img v-if="edited" :src="edited" alt="" /><i :style="focusStyle" />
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
