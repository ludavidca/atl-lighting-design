import {
  isNavigationFailure,
  NavigationFailureType,
  type RouteLocationNormalized,
} from 'vue-router'
import { carryPhoto, canCarry, motionOff } from './carry'
import { photoId } from './motionRules'
import { keepPlace } from './places'
import { DEFAULT_LOCALE, LOCALES } from '../../shared/schema/locales'
import { isLanguageSwitch, pathWithoutLocale } from './useSiteNav'

export type ScrollPlan = 'top-early' | 'keep' | 'list' | 'router'
export type PageMotion = 'relang' | 'carry' | 'fade' | 'direct' | 'none'

const QUICK = 160
const SETTLE = 60
const DIRECT_AFTER = 80
const RELANG_AFTER = 340
const CLICK_AGE = 1000
const WAIT_CAP = 2000
const ABANDON = 1000
const STALLED = 8000

const kindOf = (path: string) => {
  const [section = '', slug] = pathWithoutLocale(path).split('/').filter(Boolean)
  return slug ? `${section}/` : section
}

const samePage = (a: string, b: string) => a.replace(/\/$/, '') === b.replace(/\/$/, '')

function isBack(from: string, to: string) {
  const a = kindOf(from)
  const b = kindOf(to)
  return (
    (a === 'projects/' && (b === 'projects' || b === 'awards')) || (a === 'news/' && b === 'news')
  )
}

export function scrollPlan(move: {
  from: string
  to: string
  hash: string
  history: boolean
}): ScrollPlan {
  if (move.history || move.hash || samePage(move.from, move.to)) return 'router'
  if (isLanguageSwitch(move.from, move.to)) return 'keep'
  if (isBack(move.from, move.to)) return 'list'
  return 'top-early'
}

export function pageMotion(move: {
  from: string
  to: string
  reduced: boolean
  clickedPhoto: boolean
}): PageMotion {
  if (move.reduced) return 'none'
  if (isLanguageSwitch(move.from, move.to)) return 'relang'
  const opening = kindOf(move.to).endsWith('/') && move.clickedPhoto
  if (opening || isBack(move.from, move.to)) return 'carry'
  const to = kindOf(move.to)
  return to === 'news' || to === 'awards' ? 'direct' : 'fade'
}

const noop = () => undefined
const nextFrame = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => {
      resolve()
    }),
  )
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export function usePageChange() {
  const nuxtApp = useNuxtApp()
  const router = useRouter()
  const root = () => document.documentElement
  let arrival: 'click' | 'history' | 'history-drawn' = 'click'
  const plans = new WeakMap<object, ScrollPlan>()
  const listTops = new Map<string, number>()
  let clicked: { link: HTMLAnchorElement; at: number } | undefined
  let opened: { list: string; index: number } | undefined
  let timers: ReturnType<typeof setTimeout>[] = []
  let headStart: string | undefined
  let abandon: ReturnType<typeof setTimeout> | undefined
  let turn = 0
  const started = new WeakMap<RouteLocationNormalized, number>()
  let startedCount = 0
  let newest = 0

  const pageShown = () =>
    Promise.race([
      new Promise<void>((resolve) =>
        nuxtApp.hooks.hookOnce('page:finish', () => {
          resolve()
        }),
      ),
      wait(WAIT_CAP),
    ])

  const onPopState = (event: PopStateEvent) => {
    arrival = event.hasUAVisualTransition ? 'history-drawn' : 'history'
    headStart = undefined
  }
  const onClick = (event: MouseEvent) => {
    const link = event.target instanceof Element ? event.target.closest('a') : null
    if (!link || link.origin !== location.origin || !plainClick(event, link)) return
    clicked = { link, at: performance.now() }
    const photo = link.querySelector('img')
    if (photo?.currentSrc)
      keepPlace('opensOn', pathWithoutLocale(link.pathname), photoId(photo.currentSrc))
    const here = link.pathname === location.pathname && link.search === location.search
    if (here && !link.hash && !kindOf(link.pathname).endsWith('/'))
      window.scrollTo({ top: 0, behavior: motionOff() ? 'instant' : 'smooth' })
    if (!samePage(link.pathname, location.pathname)) startEarly(link, event)
  }
  const plainClick = (event: MouseEvent, link: HTMLAnchorElement) =>
    event.button === 0 &&
    !event.defaultPrevented &&
    !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) &&
    link.target !== '_blank' &&
    !link.hasAttribute('download')
  function startEarly(link: HTMLAnchorElement, event: MouseEvent) {
    headStart = undefined
    const motion = pageMotion({
      from: location.pathname,
      to: link.pathname,
      reduced: motionOff(),
      clickedPhoto: !!link.querySelector('img'),
    })
    if (motion !== 'fade' && motion !== 'direct' && motion !== 'relang') return
    root().classList.add(...(motion === 'relang' ? ['relanging', 'relang'] : ['leaving']))
    headStart = link.pathname
    clearTimeout(abandon)
    abandon = setTimeout(() => {
      if (event.defaultPrevented) abandon = setTimeout(giveBack, STALLED - ABANDON)
      else dropHeadStart()
    }, ABANDON)
  }
  function dropHeadStart() {
    headStart = undefined
    root().classList.remove('leaving', 'relanging', 'relang')
  }
  function giveBack() {
    headStart = undefined
    root().classList.remove('leaving', 'relang')
    timers.push(
      setTimeout(() => {
        if (!headStart) root().classList.remove('relanging')
      }, RELANG_AFTER),
    )
  }
  const clearTimers = () => {
    timers.forEach(clearTimeout)
    timers = []
  }
  function restore() {
    turn++
    clearTimers()
    clearTimeout(abandon)
    headStart = undefined
    root().classList.remove('leaving', 'relanging', 'relang', 'direct')
  }
  function langChange() {
    const html = root()
    const was = html.lang
    let watcher: MutationObserver | undefined
    const changed = new Promise<void>((resolve) => {
      watcher = new MutationObserver(() => {
        if (html.lang !== was) resolve()
      })
      watcher.observe(html, { attributeFilter: ['lang'] })
    })
    return Promise.race([changed, wait(WAIT_CAP)]).finally(() => watcher?.disconnect())
  }
  function reveal(mine: number, direct: boolean, after: Promise<void> = Promise.resolve()) {
    void Promise.all([pageShown().then(nextFrame), wait(SETTLE), after]).then(() => {
      if (mine !== turn) return
      const html = root()
      clearTimers()
      if (direct) html.classList.add('direct')
      html.classList.remove('leaving', 'relang')
      timers = [
        setTimeout(() => {
          html.classList.remove('direct')
        }, DIRECT_AFTER),
        setTimeout(() => {
          html.classList.remove('relanging')
        }, RELANG_AFTER),
      ]
    })
  }
  function fadeOf(selector: string) {
    const fades = (document.querySelector(selector)?.getAnimations() ?? []).filter(
      (a) => a.playState === 'running',
    )
    return fades.length
      ? Promise.all(fades.map((a) => a.finished.then(noop, noop))).then(noop)
      : wait(QUICK)
  }

  onMounted(() => {
    window.addEventListener('popstate', onPopState)
    document.addEventListener('click', onClick, true)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('popstate', onPopState)
    document.removeEventListener('click', onClick, true)
  })

  function takeClickedPhoto(to: RouteLocationNormalized) {
    const recent = clicked && performance.now() - clicked.at < CLICK_AGE ? clicked.link : null
    clicked = undefined
    return recent?.pathname === to.path ? recent.querySelector('img') : null
  }

  function leave() {
    clearTimers()
    turn++
    root().classList.add('leaving')
    return fadeOf('.site-main')
  }

  function relang() {
    clearTimers()
    turn++
    root().classList.add('relanging', 'relang')
    return fadeOf('.site')
  }

  const listItems = () => [...document.querySelectorAll<HTMLAnchorElement>('.site-main a')]

  function backTarget(leaving: string, list: string) {
    const items = listItems().filter((a) => a.pathname === leaving && a.querySelector('img'))
    const kept = opened?.list === list ? listItems()[opened.index] : undefined
    const item = kept && kept.pathname === leaving ? kept : items[0]
    const img = item?.querySelector('img')
    if (!img) return null
    const r = img.getBoundingClientRect()
    const top = document.querySelector('.site-header')?.getBoundingClientRect().height ?? 0
    if (r.top < top || r.bottom > window.innerHeight)
      window.scrollTo({
        top: window.scrollY + r.top - (window.innerHeight + top - r.height) / 2,
        behavior: 'instant',
      })
    return img
  }

  const viewerPhoto = () =>
    document.querySelector<HTMLImageElement>('.viewer .frame .shot.current img')

  function carry(
    to: RouteLocationNormalized,
    from: RouteLocationNormalized,
    clickedPhoto: HTMLImageElement | null,
  ) {
    const back = isBack(from.path, to.path)
    const photo = back ? viewerPhoto() : clickedPhoto
    if (!canCarry(photo)) return leave()
    if (!back) {
      const link = photo.closest('a')
      opened = link ? { list: from.path, index: listItems().indexOf(link) } : undefined
    }
    return new Promise<void>((resolve) => {
      carryPhoto(
        photo,
        () => {
          const shown = pageShown()
          resolve()
          return shown
        },
        () => (back ? backTarget(from.path, to.path) : viewerPhoto()),
        'vt-page',
      )
    })
  }

  const stopGuard = router.beforeEach((to, from) => {
    started.set(to, ++startedCount)
    const plan = scrollPlan({
      from: from.path,
      to: to.path,
      hash: to.hash,
      history: arrival !== 'click',
    })
    plans.set(to, plan)
    if (from.matched.length) listTops.set(from.path, window.scrollY)
    if (plan === 'keep' || plan === 'list') to.meta.scrollToTop = false
  })

  const localeOf = (path: string) => {
    const [first = ''] = path.split('/').filter(Boolean)
    return LOCALES.find((code) => code === first) ?? DEFAULT_LOCALE
  }
  let localeWork = Promise.resolve()
  function settleLocale() {
    localeWork = localeWork.then(async () => {
      const i18n = nuxtApp.$i18n
      const wanted = localeOf(router.currentRoute.value.path)
      if (wanted === i18n.locale.value) return
      await i18n.finalizePendingLocaleChange()
      if (wanted === i18n.locale.value) return
      await i18n.loadLocaleMessages(wanted)
      i18n.locale.value = wanted
    }, noop)
  }

  function land(to: RouteLocationNormalized) {
    const html = root()
    const after = localeOf(to.path) === nuxtApp.$i18n.locale.value ? undefined : langChange()
    settleLocale()
    if (!html.matches('.leaving, .relang, .relanging, .direct')) return
    const direct =
      html.classList.contains('leaving') && ['news', 'awards'].includes(kindOf(to.path))
    reveal(++turn, direct, after)
  }

  function overtaken(to: RouteLocationNormalized) {
    const order = started.get(to) ?? startedCount
    if (order < newest || (headStart && !samePage(headStart, to.path))) return true
    newest = order
    return false
  }

  function stay() {
    newest = startedCount + 1
    restore()
  }

  async function motionGuard(to: RouteLocationNormalized, from: RouteLocationNormalized) {
    if (overtaken(to)) return
    const came = arrival
    arrival = 'click'
    clearTimeout(abandon)
    headStart = undefined
    if (!from.matched.length || samePage(to.path, from.path) || came === 'history-drawn') {
      if (from.matched.length) restore()
      return
    }
    const photo = takeClickedPhoto(to)
    const motion = pageMotion({
      from: from.path,
      to: to.path,
      reduced: motionOff(),
      clickedPhoto: !!photo,
    })
    if (motion === 'relang') return relang()
    if (motion === 'carry') return carry(to, from, photo)
    if (motion === 'fade' || motion === 'direct') return leave()
  }
  const stopMotion = router.beforeResolve(motionGuard)
  const stopErrors = router.onError(stay)

  const stopScroll = router.afterEach((to, _from, failure) => {
    if (failure) {
      const replaced = isNavigationFailure(failure, NavigationFailureType.cancelled)
      if (!replaced) stay()
      return
    }
    land(to)
    const plan = plans.get(to)
    if (plan === 'top-early') window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    if (plan === 'list') {
      const top = listTops.get(to.path) ?? 0
      nuxtApp.hooks.hookOnce('page:finish', () => {
        window.scrollTo({ top, left: 0, behavior: 'instant' })
      })
    }
  })
  onBeforeUnmount(() => {
    stopGuard()
    stopMotion()
    stopErrors()
    stopScroll()
    clearTimers()
    clearTimeout(abandon)
  })
}
