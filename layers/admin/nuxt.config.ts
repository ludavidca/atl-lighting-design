export default defineNuxtConfig({
  routeRules: { '/admin/**': { ssr: false } },
  nitro: { prerender: { routes: ['/admin'] } },
})
