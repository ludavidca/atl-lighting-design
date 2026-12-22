import { motionOff, onScreen } from './carry'

const SETTLE = 60
const NAMES_OUT = 120
const NAMES_IN = 160
const DISSOLVE = 320
const SOFT = 'cubic-bezier(.4,0,.2,1)'

export interface Place {
  photo: string
  box: string
}

export function keptPlaces(before: Place[], after: Place[]) {
  const was = new Set(before.map((p) => `${p.photo} ${p.box}`))
  return after.filter((p) => was.has(`${p.photo} ${p.box}`))
}

const placeOf = (tile: Element): Place => {
  const r = tile.getBoundingClientRect()
  return {
    photo: tile.querySelector('img')?.getAttribute('src') ?? '',
    box: [r.left, r.top + window.scrollY, r.width, r.height].map((v) => Math.round(v)).join(),
  }
}

const shown = (grid: Element) =>
  [...grid.querySelectorAll(':scope > *')]
    .filter(onScreen)
    .map((tile) => ({ tile, ...placeOf(tile) }))

const labelOf = (tile: Element) => tile.querySelector('[data-carry-cap]')

function frozen(grid: HTMLElement) {
  const copy = grid.cloneNode(true) as HTMLElement
  const painted = [...grid.querySelectorAll('img')].map(
    (img) => img.complete && img.naturalWidth > 0,
  )
  copy.querySelectorAll('img').forEach((img, i) => {
    if (painted[i]) img.decoding = 'sync'
    else img.remove()
  })
  copy.querySelectorAll(':scope > a').forEach((link) => {
    const tile = document.createElement('span')
    ;[...link.attributes]
      .filter((attr) => attr.name !== 'href')
      .forEach((attr) => {
        tile.setAttribute(attr.name, attr.value)
      })
    tile.append(...link.childNodes)
    link.replaceWith(tile)
  })
  return copy
}

let turn = 0

export async function dissolveGrid(grid: HTMLElement, change: () => Promise<unknown>) {
  const mine = ++turn
  document.querySelectorAll('[data-grid-still]').forEach((n) => {
    n.remove()
  })
  if (motionOff()) {
    await change()
    return
  }
  const box = grid.getBoundingClientRect()
  const before = shown(grid)
  const copy = frozen(grid)
  const still = document.createElement('div')
  still.dataset.gridStill = ''
  still.setAttribute('aria-hidden', 'true')
  still.inert = true
  Object.assign(still.style, {
    position: 'absolute',
    zIndex: '20',
    overflow: 'hidden',
    background: 'var(--bg)',
    pointerEvents: 'none',
    left: `${String(box.left)}px`,
    top: `${String(box.top + window.scrollY)}px`,
    width: `${String(box.width)}px`,
    height: `${String(Math.max(0, window.innerHeight - box.top))}px`,
  })
  still.append(copy)
  document.body.append(still)
  const holder = grid.parentElement
  if (holder) holder.style.minHeight = `${String(holder.offsetHeight)}px`
  await change()
  await new Promise((resolve) => setTimeout(resolve, SETTLE))
  if (mine !== turn) return
  const now = shown(grid)
  const kept = keptPlaces(before, now)
  const keptPhotos = new Set(kept.map((p) => p.photo))
  shown(copy)
    .filter((x) => !keptPhotos.has(x.photo))
    .forEach(({ tile }) =>
      labelOf(tile)?.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: NAMES_OUT,
        fill: 'forwards',
      }),
    )
  now
    .filter((x) => !kept.includes(x))
    .forEach(({ tile }) =>
      labelOf(tile)?.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: NAMES_IN,
        delay: NAMES_IN,
        fill: 'backwards',
      }),
    )
  const finish = () => {
    still.remove()
    if (mine === turn && holder) holder.style.minHeight = ''
  }
  still.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: DISSOLVE,
    easing: SOFT,
    fill: 'forwards',
  }).onfinish = finish
  setTimeout(finish, DISSOLVE + 40)
}
