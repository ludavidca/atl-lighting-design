export const LOCALES = ['en', 'cn'] as const

export type Locale = (typeof LOCALES)[number]

export const DEFAULT_LOCALE: Locale = 'en'

export const LANGUAGE_TAGS: Record<Locale, string> = { en: 'en', cn: 'zh-Hans' }
