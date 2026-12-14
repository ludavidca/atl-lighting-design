import type { Image, News, Text } from '../../shared/schema/content'
import { LANGUAGE_TAGS, type Locale } from '../../shared/schema/locales'

type Story = Pick<News, 'slug' | 'date' | 'body' | 'cover'>

const CARDS = 3

export function newestFirst<T extends Story>(list: T[]): T[] {
  return list.toSorted((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))
}

export function newsLayout<T>(list: T[]): { lead: T | undefined; cards: T[]; rows: T[] } {
  return { lead: list[0], cards: list.slice(1, 1 + CARDS), rows: list.slice(1 + CARDS) }
}

export function newsNeighbours<T extends Story>(
  list: T[],
  slug: string,
): { newer: T | undefined; older: T | undefined } {
  const index = list.findIndex((item) => item.slug === slug)
  if (index < 0) return { newer: undefined, older: undefined }
  return { newer: list[index - 1], older: list[index + 1] }
}

export function newsPhotos(item: Story): Image[] {
  const inText = item.body.flatMap((block) => (block.type === 'image' ? [block.image] : []))
  const all = item.cover ? [item.cover, ...inText] : inText
  return all.filter((image, index) => all.findIndex((other) => other.id === image.id) === index)
}

export function newsParagraphs(item: Story, locale: Locale): string[] {
  return item.body.flatMap((block) => (block.type === 'paragraph' ? [block.text[locale]] : []))
}

export function newsDate(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(LANGUAGE_TAGS[locale], {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`))
}

export interface NewsSummary {
  slug: string
  date: string
  title: Text
  excerpt: Text
  image: Image | undefined
}

export function newsSummary(item: Story & Pick<News, 'title'>): NewsSummary {
  const first = item.body.find((block) => block.type === 'paragraph')
  return {
    slug: item.slug,
    date: item.date,
    title: item.title,
    excerpt: first?.text ?? { en: '', cn: '' },
    image: newsPhotos(item)[0],
  }
}

export function useNewsList() {
  return useAsyncData(
    'news',
    async () => newestFirst(await contentFolder('news')).map(newsSummary),
    { default: () => [] },
  )
}

export function useNewsStory(slug: string) {
  return useAsyncData(`news:${slug}`, async () => {
    const list = newestFirst(await contentFolder('news'))
    const story = list.find((item) => item.slug === slug)
    if (!story) return null
    const { newer, older } = newsNeighbours(list, slug)
    return {
      story,
      newer: newer && newsSummary(newer),
      older: older && newsSummary(older),
    }
  })
}
