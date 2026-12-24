import type { Image, News, Text } from '~~/shared/schema/content'
import { LANGUAGE_TAGS, type Locale } from '../../shared/schema/locales'
import { editedSize } from '../../shared/schema/photo-sizes'
import { joinWords } from './useProjects'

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

export function newsLayout<T extends { image?: unknown }>(
  list: T[],
): { lead: T | undefined; cards: T[]; rows: T[] } {
  const featured = list.filter((item) => item.image).slice(0, 1 + CARDS)
  return {
    lead: featured[0],
    cards: featured.slice(1),
    rows: list.filter((item) => !featured.includes(item)),
  }
}

export function newsPhotos(item: Story, stand?: Image): Image[] {
  const inText = item.body.flatMap((block) => (block.type === 'image' ? [block.image] : []))
  const all = item.cover ? [item.cover, ...inText] : inText
  const own = all.filter(
    (image, index) => all.findIndex((other) => other.id === image.id) === index,
  )
  return own.length || !stand ? own : [stand]
}

export function storyFrameWidth(photos: Image[], ratio = 1.5): number {
  return Math.max(
    0,
    ...photos.map((photo) => {
      const { width, height } = editedSize(photo)
      return Math.max(width, Math.round(height * ratio))
    }),
  )
}

export function newsSummary(item: Story, stand?: Image): NewsSummary {
  const first = item.body.find((block) => block.type === 'paragraph')
  return {
    slug: item.slug,
    date: item.date,
    title: item.title,
    excerpt: first?.text,
    image: newsPhotos(item, stand)[0],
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

export function unbrokenTitle(title: string, locale: Locale): string {
  return locale === 'cn' ? joinWords(title) : title
}
