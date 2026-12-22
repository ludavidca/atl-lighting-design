import {
  isCounted,
  linkEvent,
  routeEvent,
  sendToUmami,
  umamiBody,
  type SiteEvent,
} from '~/composables/analytics'

export default defineNuxtPlugin((nuxtApp) => {
  const website = useRuntimeConfig().public.umamiWebsiteId
  if (!website || navigator.webdriver) return
  const router = useRouter()
  let referrer = document.referrer
  let started = false
  let pending: (() => void) | undefined

  function record(event?: SiteEvent) {
    const route = router.currentRoute.value
    if (!isCounted(route.path)) return
    const page = {
      hostname: location.hostname,
      language: navigator.language,
      referrer,
      screen: `${String(screen.width)}x${String(screen.height)}`,
      title: document.title,
      url: route.fullPath.replace(/#.*$/, ''),
    }
    void sendToUmami(umamiBody(website, page, event))
  }

  nuxtApp.hooks.hookOnce('app:mounted', () => {
    nuxtApp.hooks.hookOnce('app:suspense:resolve', () => {
      started = true
      record()
    })
  })
  nuxtApp.hook('page:finish', () => {
    if (pending) setTimeout(pending)
    pending = undefined
  })
  router.afterEach((to, from, failure) => {
    if (
      !started ||
      failure ||
      (to.path === from.path && to.fullPath.split('#')[0] === from.fullPath.split('#')[0])
    )
      return
    const visit = () => {
      referrer = location.origin + from.fullPath
      record()
      const event = routeEvent(to, from)
      if (event) record(event)
    }
    if (to.path === from.path) visit()
    else pending = visit
  })
  document.addEventListener('click', (click) => {
    const link = click.target instanceof Element ? click.target.closest('a[href]') : null
    const event = link && linkEvent(link.getAttribute('href') ?? '')
    if (event) record(event)
  })
})
