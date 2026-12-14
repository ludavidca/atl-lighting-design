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

  nuxtApp.hook('app:mounted', () => {
    record()
  })
  router.afterEach((to, from, failure) => {
    if (
      failure ||
      (to.path === from.path && to.fullPath.split('#')[0] === from.fullPath.split('#')[0])
    )
      return
    referrer = location.origin + from.fullPath
    void nextTick(() => {
      record()
      const event = routeEvent(to, from)
      if (event) record(event)
    })
  })
  document.addEventListener('click', (click) => {
    const link = click.target instanceof Element ? click.target.closest('a[href]') : null
    const event = link && linkEvent(link.getAttribute('href') ?? '')
    if (event) record(event)
  })
})
