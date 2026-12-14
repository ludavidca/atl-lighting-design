import { readFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import type { NuxtPage } from 'nuxt/schema'
import { sitemapPaths, sitemapXml } from './app/composables/seo'
import { DEFAULT_LOCALE, LANGUAGE_TAGS, LOCALES } from './shared/schema/locales'

const devPages = process.env.ATL_DEV_PAGES === '1'
const contentDir = resolve(process.env.ATL_CONTENT ?? 'content')

function siteUrl(): string {
  const firebase = JSON.parse(readFileSync('.firebaserc', 'utf8')) as {
    projects: { default: string }
  }
  const url = new URL(process.env.SITE_URL || `https://${firebase.projects.default}.web.app`)
  if (url.protocol !== 'https:') throw new Error('SITE_URL must start with https://')
  return url.origin
}

const dropDevPages = (pages: NuxtPage[]) => {
  const kept = pages.filter((page) => page.path !== '/dev' && !page.path.startsWith('/dev/'))
  pages.splice(0, pages.length, ...kept)
}

export default defineNuxtConfig({
  modules: ['@nuxt/eslint', '@nuxtjs/i18n', './build/public-boundary'],
  devtools: { enabled: true },
  components: [{ path: '~/components', pathPrefix: false }],
  alias: { '#content': contentDir },
  css: ['~/assets/css/main.css'],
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
  runtimeConfig: {
    public: { siteUrl: siteUrl(), umamiWebsiteId: process.env.UMAMI_WEBSITE_ID ?? '' },
  },
  prerender: { routes: [...LOCALES.map((code) => `/search/${code}.json`), '/robots.txt'] },
  experimental: { viewTransition: true },
  compatibilityDate: '2025-07-15',
  nitro: {
    prerender: { failOnError: true },
    serverAssets: [{ baseName: 'content', dir: contentDir }],
    ...(devPages && { output: { dir: 'node_modules/.cache/dev-site' } }),
  },
  vite: { plugins: [tailwindcss()] },
  hooks: {
    'pages:extend'(pages) {
      if (!devPages && process.env.NODE_ENV === 'production') dropDevPages(pages)
    },
    'nitro:init'(nitro) {
      const pages: string[] = []
      nitro.hooks.hook('prerender:route', (route) => {
        if (!route.error && route.fileName?.endsWith('.html')) pages.push(route.route)
      })
      nitro.hooks.hook('prerender:done', async () => {
        const xml = sitemapXml(siteUrl(), sitemapPaths(pages))
        await writeFile(join(nitro.options.output.publicDir, 'sitemap.xml'), xml)
      })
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
    baseUrl: siteUrl(),
  },
})
