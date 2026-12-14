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

export function nextHeaderState(state: HeaderState, y: number): HeaderState {
  const dy = y - state.y
  const run = dy > 0 === state.run > 0 ? state.run + dy : dy
  let visibility = state.visibility
  if (y < TOP || run < -RETURN_AFTER) visibility = 'shown'
  else if (run > LEAVE_AFTER) visibility = 'gone'
  return { y, run, visibility, shade: y >= TOP ? 'over' : 'clear' }
}

export function useHeaderScroll() {
  const state = ref<HeaderState>(HEADER_START)
  const onScroll = () => {
    state.value = nextHeaderState(state.value, window.scrollY)
  }
  onMounted(() => {
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
  })
  onBeforeUnmount(() => {
    window.removeEventListener('scroll', onScroll)
  })
  return state
}
