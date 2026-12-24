import { motionOff } from './carry'

const OUT = 'cubic-bezier(.2,.7,.2,1)'
const SOFT = 'cubic-bezier(.4,0,.2,1)'
const STAGGER = 80

const RISE: Keyframe[] = [
  { opacity: 0, transform: 'translateY(14px)' },
  { opacity: 1, transform: 'none' },
]
const REGRADE: Keyframe[] = [
  { opacity: 0, filter: 'brightness(0.15) contrast(1.3)' },
  { opacity: 1, filter: 'brightness(0.62) contrast(1.17)', offset: 0.45 },
  { opacity: 1, filter: 'brightness(1) contrast(1)' },
]

export function riseIn(parts: Element[], first = 0, after = 0) {
  if (motionOff()) return
  parts.forEach((part, index) =>
    part.animate(RISE, {
      duration: 640,
      delay: after + Math.min(first + index, 3) * STAGGER,
      easing: OUT,
      fill: 'backwards',
    }),
  )
}

export function layerIn(layer: Element) {
  if (motionOff()) return
  layer.animate([{ backgroundColor: 'rgb(11 11 13 / 0)' }, {}], { duration: 320, easing: OUT })
}

export function photoIn(photo: Element | null | undefined, caption: Element | null) {
  if (motionOff()) return
  photo?.animate(REGRADE, { duration: 960, delay: 240, easing: SOFT, fill: 'backwards' })
  caption?.animate(RISE, { duration: 640, delay: 480, easing: OUT, fill: 'backwards' })
}

export function layerOut(layer: Element, done: () => void): Animation | undefined {
  if (motionOff()) {
    done()
    return undefined
  }
  const fade = layer.animate([{ opacity: getComputedStyle(layer).opacity }, { opacity: 0 }], {
    duration: 160,
    easing: SOFT,
    fill: 'forwards',
  })
  fade.onfinish = () => {
    done()
    fade.cancel()
  }
  return fade
}
