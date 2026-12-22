import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import type { NuxtPage } from 'nuxt/schema'
import { DEFAULT_LOCALE, LANGUAGE_TAGS, LOCALES } from './shared/schema/locales'

const devPages = process.env.ATL_DEV_PAGES === '1'

const dropDevPages = (pages: NuxtPage[]) => {
  const kept = pages.filter((page) => page.path !== '/dev' && !page.path.startsWith('/dev/'))
  pages.splice(0, pages.length, ...kept)
}

export default defineNuxtConfig({
  modules: ['@nuxt/eslint', '@nuxtjs/i18n', './build/public-boundary', './build/cn-fonts'],
  devtools: { enabled: true },
  components: [{ path: '~/components', pathPrefix: false }],
  alias: { '#content': resolve(process.env.ATL_CONTENT ?? 'content') },
  css: ['~/assets/css/main.css'],
  experimental: { navigationRepaint: false },
  app: {
    head: {
      link: [
        { rel: 'icon', href: '/favicon.ico', sizes: '16x16 32x32 48x48' },
        { rel: 'icon', href: '/favicon.png', type: 'image/png', sizes: '48x48' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      ],
      meta: [{ name: 'color-scheme', content: 'dark' }],
      style: [{ innerHTML: 'html{background:#0b0b0d}' }],
      script: [{ innerHTML: "document.documentElement.classList.add('js')" }],
    },
  },
  compatibilityDate: '2025-07-15',
  nitro: {
    prerender: { failOnError: true },
    ...(devPages && { output: { dir: 'node_modules/.cache/dev-site' } }),
  },
  vite: { plugins: [tailwindcss()] },
  hooks: {
    'pages:extend'(pages) {
      if (!devPages && process.env.NODE_ENV === 'production') dropDevPages(pages)
    },
  },
  i18n: {
    strategy: 'prefix_except_default',
    defaultLocale: DEFAULT_LOCALE,
    locales: LOCALES.map((code) => ({
      code,
      language: LANGUAGE_TAGS[code],
      file: `${code}.json`,
    })),
    detectBrowserLanguage: false,
    skipSettingLocaleOnNavigate: true,
  },
})
