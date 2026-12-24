export interface HeaderState {
  y: number
  run: number
  visibility: 'shown' | 'gone'
  shade: 'clear' | 'over'
}

export const HEADER_START: HeaderState = { y: 0, run: 0, visibility: 'shown', shade: 'clear' }

const TOP = 80
const LEAVE_AFTER = 24
const RETURN_AFTER = 16

export function nextHeaderState(state: HeaderState, y: number, blocked = false): HeaderState {
  const dy = y - state.y
  const run = dy > 0 === state.run > 0 ? state.run + dy : dy
  let visibility = state.visibility
  if (blocked) visibility = 'gone'
  else if (y < TOP || run < -RETURN_AFTER) visibility = 'shown'
  else if (run > LEAVE_AFTER) visibility = 'gone'
  return { y, run, visibility, shade: y >= TOP ? 'over' : 'clear' }
}

export function settledHeader(y: number, blocked = false): HeaderState {
  return { y, run: 0, visibility: blocked ? 'gone' : 'shown', shade: y >= TOP ? 'over' : 'clear' }
}

export function headerAfterScroll(
  state: HeaderState,
  y: number,
  pageMade: boolean,
  blocked = false,
): HeaderState {
  return pageMade ? settledHeader(y, blocked) : nextHeaderState(state, y, blocked)
}

export function restedHeader(state: HeaderState, inBand: boolean): HeaderState {
  const heldBack = state.visibility === 'gone' && state.run < -RETURN_AFTER && !inBand
  return heldBack ? { ...state, visibility: 'shown' } : state
}

const LOOK_AHEAD = 200
const REST = 150

function markedInBand(ahead = LOOK_AHEAD): boolean {
  const bottom = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0
  return [...document.querySelectorAll('[data-header-clear]')].some((el) => {
    const box = el.getBoundingClientRect()
    return box.height > 0 && box.top < bottom && box.bottom > -ahead
  })
}

const SETTLE = 100

export function useHeaderScroll() {
  const state = ref<HeaderState>(HEADER_START)
  const onScroll = () => {
    const pageMade = document.documentElement.matches('.leaving, .vt-page')
    const blocked = markedInBand(pageMade ? 0 : LOOK_AHEAD)
    state.value = headerAfterScroll(state.value, window.scrollY, pageMade, blocked)
    clearTimeout(rest)
    rest = setTimeout(atRest, REST)
  }
  let rest: ReturnType<typeof setTimeout> | undefined
  const atRest = () => (state.value = restedHeader(state.value, markedInBand(0)))
  const settle = () => (state.value = settledHeader(window.scrollY, markedInBand(0)))
  let timer: ReturnType<typeof setTimeout> | undefined
  const stopSettle = useNuxtApp().hook('page:finish', () => {
    clearTimeout(timer)
    timer = setTimeout(settle, SETTLE)
  })
  const ownScroll = () => {
    clearTimeout(timer)
  }
  const INPUTS = ['wheel', 'touchmove', 'keydown'] as const
  onMounted(() => {
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    for (const input of INPUTS) window.addEventListener(input, ownScroll, { passive: true })
  })
  onBeforeUnmount(() => {
    window.removeEventListener('scroll', onScroll)
    for (const input of INPUTS) window.removeEventListener(input, ownScroll)
    stopSettle()
    clearTimeout(timer)
    clearTimeout(rest)
  })
  return state
}
