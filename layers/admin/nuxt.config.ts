export default defineNuxtConfig({
  routeRules: { '/admin/**': { ssr: false } },
  prerender: { routes: ['/admin'] },
})
