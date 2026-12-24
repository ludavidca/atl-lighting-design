import { robotsTxt } from '../../app/composables/seo'

export default defineEventHandler((event) => {
  setHeader(event, 'content-type', 'text/plain; charset=utf-8')
  return robotsTxt(useRuntimeConfig().public.siteUrl)
})
