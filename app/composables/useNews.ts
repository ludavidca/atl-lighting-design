import type { Image, News, Text } from '~~/shared/schema/content'
import { LANGUAGE_TAGS, type Locale } from '../../shared/schema/locales'

type Story = Pick<News, 'slug' | 'date' | 'title' | 'body' | 'cover'>

export interface NewsSummary {
  slug: string
  date: string
  title: Text
  excerpt: Text | undefined
  image: Image | undefined
}

const CARDS = 3

export function newestFirst<T extends Story>(list: T[]): T[] {
  return list.toSorted((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))
}

export function newsLayout<T>(list: T[]): { lead: T | undefined; cards: T[]; rows: T[] } {
  return { lead: list[0], cards: list.slice(1, 1 + CARDS), rows: list.slice(1 + CARDS) }
}

export function newsPhotos(item: Story): Image[] {
  const inText = item.body.flatMap((block) => (block.type === 'image' ? [block.image] : []))
  const all = item.cover ? [item.cover, ...inText] : inText
  return all.filter((image, index) => all.findIndex((other) => other.id === image.id) === index)
}

export function newsSummary(item: Story): NewsSummary {
  const first = item.body.find((block) => block.type === 'paragraph')
  return {
    slug: item.slug,
    date: item.date,
    title: item.title,
    excerpt: first?.text,
    image: newsPhotos(item)[0],
  }
}

export function newsStory<T extends Story>(newest: T[], slug: string) {
  const index = newest.findIndex((item) => item.slug === slug)
  const story = newest[index]
  if (!story) return null
  const [newer, older] = [newest[index - 1], newest[index + 1]]
  return {
    story,
    newer: newer && newsSummary(newer),
    older: older && newsSummary(older),
  }
}

export function newsDate(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(LANGUAGE_TAGS[locale], {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`))
}
