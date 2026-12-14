<script setup lang="ts">
import Cropper from 'cropperjs'
import 'cropperjs/dist/cropper.css'
import { rotatedSize, type Image } from '~~/shared/schema/content'
import { words, type Lang, type WordKey } from '../words'

type Mode = 'crop' | 'focus'
type Turn = 0 | 90 | 180 | 270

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
const box = ref<Pick<Image, 'rotate' | 'crop'>>({
  rotate: props.photo.rotate,
  crop: props.photo.crop,
})
const cropChanged = ref(false)
const picture = useTemplateRef<HTMLImageElement>('picture')
let cropper: Cropper | undefined

const clamp = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 1000) / 1000

function start() {
  const img = picture.value
  if (!img || cropper) return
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
      if (crop) {
        const scale = img.naturalWidth / props.photo.width
        cropper.setData({
          x: crop.x * scale,
          y: crop.y * scale,
          width: crop.width * scale,
          height: crop.height * scale,
        })
      }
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

function cropped(): Pick<Image, 'rotate' | 'crop'> {
  const img = picture.value
  if (!cropper || !img) return box.value
  const data = cropper.getData(true)
  const rotate = (((data.rotate % 360) + 360) % 360 || undefined) as Exclude<Turn, 0> | undefined
  const bounds = rotatedSize({ ...props.photo, rotate })
  const scale = props.photo.width / img.naturalWidth
  const x = Math.max(0, Math.round(data.x * scale))
  const y = Math.max(0, Math.round(data.y * scale))
  const area = {
    x,
    y,
    width: Math.min(bounds.width - x, Math.round(data.width * scale)),
    height: Math.min(bounds.height - y, Math.round(data.height * scale)),
  }
  const whole = area.width >= bounds.width * 0.995 && area.height >= bounds.height * 0.995
  return { ...(rotate && { rotate }), ...(!whole && { crop: area }) }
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
  focus.value = {
    x: clamp((event.clientX - box.left) / box.width),
    y: clamp((event.clientY - box.top) / box.height),
  }
}

function moveFocus(event: KeyboardEvent) {
  const step = KEYS[event.key]
  if (!step) return
  event.preventDefault()
  const at = focus.value ?? { x: 0.5, y: 0.5 }
  focus.value = { x: clamp(at.x + step[0]), y: clamp(at.y + step[1]) }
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
  <div class="scrim" @click.self="emit('close')">
    <div class="dialog big" role="dialog" aria-modal="true" aria-labelledby="crop-title">
      <h2 id="crop-title">{{ w('cropTitle') }}</h2>
      <button class="iconbtn x" type="button" :aria-label="w('close')" @click="emit('close')">
        <EditorIcon name="close" />
      </button>
      <div class="seg crop-modes">
        <button type="button" :aria-pressed="mode === 'crop'" @click="mode = 'crop'">
          <EditorIcon name="crop" />{{ w('cropAndTurn') }}
        </button>
        <button type="button" :aria-pressed="mode === 'focus'" @click="leaveCrop">
          <EditorIcon name="target" />{{ w('focusPoint') }}
        </button>
      </div>
      <template v-if="mode === 'crop'">
        <div class="cropbox">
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
    </div>
  </div>
</template>
