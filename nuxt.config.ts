import tailwindcss from '@tailwindcss/vite'
import { DEFAULT_LOCALE, LANGUAGE_TAGS, LOCALES } from './shared/schema/locales'

export default defineNuxtConfig({
  modules: ['@nuxt/eslint', '@nuxtjs/i18n', './build/public-boundary'],
  devtools: { enabled: true },
  css: ['~/assets/css/main.css'],
  compatibilityDate: '2025-07-15',
  nitro: { prerender: { failOnError: true } },
  vite: { plugins: [tailwindcss()] },
  i18n: {
    strategy: 'prefix_except_default',
    defaultLocale: DEFAULT_LOCALE,
    locales: LOCALES.map((code) => ({
      code,
      language: LANGUAGE_TAGS[code],
      file: `${code}.json`,
    })),
    detectBrowserLanguage: false,
  },
})
