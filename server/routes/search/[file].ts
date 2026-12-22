import { buildIndex } from '../../../app/composables/search'
import cn from '../../../i18n/locales/cn.json'
import en from '../../../i18n/locales/en.json'
import { LOCALES, type Locale } from '../../../shared/schema/locales'

const WORDS = { en, cn }

const isLocale = (value: string | undefined): value is Locale =>
  (LOCALES as readonly (string | undefined)[]).includes(value)

export default defineEventHandler(async (event) => {
  const locale = /^(\w+)\.json$/.exec(getRouterParam(event, 'file') ?? '')?.[1]
  if (!isLocale(locale)) throw createError({ status: 404 })
  const content = await siteFiles()
  const [projects, news, categories, order, awards] = await Promise.all([
    content.projects(),
    content.news(),
    content.file('categories'),
    content.file('order'),
    content.file('awards'),
  ])
  return buildIndex({
    projects,
    news,
    categories: categories ?? [],
    order: order ?? {},
    awards: awards ?? { bodies: [], awards: [] },
    locale,
    shortlisted: (name) => WORDS[locale].awards.shortlisted.replace('{name}', name),
  })
})
