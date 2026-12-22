import { isLanguageSwitch } from './useSiteNav'

export type ScrollPlan = 'top-early' | 'keep' | 'router'

export function scrollPlan(move: {
  from: string
  to: string
  hash: string
  history: boolean
}): ScrollPlan {
  if (isLanguageSwitch(move.from, move.to)) return 'keep'
  if (move.history || move.hash || move.from === move.to) return 'router'
  return 'top-early'
}

export function usePageChange() {
  const nuxtApp = useNuxtApp()
  const router = useRouter()
  let history = false
  const plans = new WeakMap<object, ScrollPlan>()
  let dissolve: ViewTransition | undefined

  const onPopState = () => {
    history = true
    dissolve?.skipTransition()
  }
  onMounted(() => {
    window.addEventListener('popstate', onPopState)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('popstate', onPopState)
  })

  const stopGuard = router.beforeEach((to, from) => {
    const plan = scrollPlan({ from: from.path, to: to.path, hash: to.hash, history })
    plans.set(to, plan)
    history = false
    if (plan === 'keep') {
      to.meta.scrollToTop = false
      to.meta.viewTransition = false
    }
    if (dissolve) to.meta.viewTransition = false
  })
  const stopDissolve = nuxtApp.hook('page:view-transition:start', (transition) => {
    dissolve = transition
    const done = () => {
      if (dissolve === transition) dissolve = undefined
    }
    transition.finished.then(done, done)
  })
  const stopScroll = router.afterEach((to, _from, failure) => {
    if (!failure && plans.get(to) === 'top-early')
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  })
  onBeforeUnmount(() => {
    stopGuard()
    stopScroll()
    stopDissolve()
  })
}
