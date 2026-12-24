export interface HeaderState {
  y: number
  run: number
  visibility: 'shown' | 'gone' | 'cleared'
  shade: 'clear' | 'over'
}

export const HEADER_START: HeaderState = { y: 0, run: 0, visibility: 'shown', shade: 'clear' }

const TOP = 80
const LEAVE_AFTER = 24
const RETURN_AFTER = 16

export function nextHeaderState(state: HeaderState, y: number, covering = false): HeaderState {
  const dy = y - state.y
  const run = dy > 0 === state.run > 0 ? state.run + dy : dy
  let visibility: HeaderState['visibility'] =
    state.visibility === 'cleared' ? 'gone' : state.visibility
  if (y < TOP || run < -RETURN_AFTER) visibility = 'shown'
  else if (run > LEAVE_AFTER) visibility = 'gone'
  if (covering) visibility = 'cleared'
  return { y, run, visibility, shade: y >= TOP ? 'over' : 'clear' }
}

export function settledHeader(y: number, covering = false): HeaderState {
  return {
    y,
    run: 0,
    visibility: covering ? 'cleared' : 'shown',
    shade: y >= TOP ? 'over' : 'clear',
  }
}

export function headerAfterScroll(
  state: HeaderState,
  y: number,
  pageMade: boolean,
  covering = false,
): HeaderState {
  return pageMade ? settledHeader(y, covering) : nextHeaderState(state, y, covering)
}

function coveringMarked(): boolean {
  const bottom = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0
  return [...document.querySelectorAll('[data-header-clear]')].some((el) => {
    const box = el.getBoundingClientRect()
    return box.top < bottom && box.bottom > 0
  })
}

const SETTLE = 100

export function useHeaderScroll() {
  const state = ref<HeaderState>(HEADER_START)
  const onScroll = () => {
    const pageMade = document.documentElement.matches('.leaving, .vt-page')
    state.value = headerAfterScroll(state.value, window.scrollY, pageMade, coveringMarked())
  }
  const settle = () => (state.value = settledHeader(window.scrollY, coveringMarked()))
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
  })
  return state
}
