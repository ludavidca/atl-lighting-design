import { describe, expect, it } from 'vitest'
import type { News } from '~~/shared/schema/content'
import type { Public } from './usePublicContent'
import {
  newestFirst,
  newsDate,
  newsLayout,
  newsPhotos,
  newsStory,
  newsSummary,
  storyFrameWidth,
  unbrokenTitle,
} from './useNews'

const photo = (id: string) => ({ id, width: 2400, height: 1600 })
const story = (slug: string, date: string, extra: Partial<Public<News>> = {}): Public<News> => ({
  slug,
  date,
  title: { en: slug, cn: slug },
  body: [{ type: 'paragraph', text: { en: `${slug} text`, cn: `${slug} 正文` } }],
  hidden: false,
  ...extra,
})

describe('news', () => {
  it('T009-1 lists newest first, so changing a date re-sorts the list', () => {
    const list = [story('a', '2024-03-01'), story('b', '2025-01-09'), story('c', '2019-06-21')]
    expect(newestFirst(list).map((item) => item.slug)).toEqual(['b', 'a', 'c'])
    const changed = list.map((item) => (item.slug === 'c' ? { ...item, date: '2026-01-01' } : item))
    expect(newestFirst(changed).map((item) => item.slug)).toEqual(['c', 'b', 'a'])
  })

  it('links each story to the next newer and older one', () => {
    const list = [
      story('new', '2025-01-01'),
      story('mid', '2024-01-01'),
      story('old', '2023-01-01'),
    ]
    expect(newsStory(list, 'mid')).toMatchObject({
      story: { slug: 'mid' },
      newer: { slug: 'new', excerpt: { en: 'new text' } },
      older: { slug: 'old' },
    })
    expect(newsStory(list, 'new')?.newer).toBeUndefined()
    expect(newsStory(list, 'old')?.older).toBeUndefined()
    expect(newsStory(list, 'missing')).toBeNull()
  })

  it('features the newest four stories with a picture; the rest stay in the list, newest first', () => {
    const item = (slug: string, image: boolean) => ({
      slug,
      image: image ? photo(slug) : undefined,
    })
    const list = [
      item('a', false),
      item('b', true),
      item('c', false),
      item('d', true),
      item('e', true),
      item('f', true),
      item('g', true),
    ]
    const { lead, cards, rows } = newsLayout(list)
    expect(lead?.slug).toBe('b')
    expect(cards.map(({ slug }) => slug)).toEqual(['d', 'e', 'f'])
    expect(rows.map(({ slug }) => slug)).toEqual(['a', 'c', 'g'])
    const few = newsLayout([item('a', false), item('b', true)])
    expect([few.lead?.slug, few.cards, few.rows.map(({ slug }) => slug)]).toEqual(['b', [], ['a']])
    expect(newsLayout([item('a', false)])).toEqual({
      lead: undefined,
      cards: [],
      rows: [item('a', false)],
    })
  })

  it('a story with no photo of its own shows the stand-in photo', () => {
    const story = { slug: 's', date: '2024-01-01', title: { en: 'S', cn: 'S' }, body: [] }
    expect(newsSummary(story, photo('office')).image?.id).toBe('office')
    expect(newsPhotos(story, photo('office')).map((image) => image.id)).toEqual(['office'])
    expect(newsSummary(story).image).toBeUndefined()
  })

  it('T009-3 shows the cover first, then each photo in the text once, or none', () => {
    const many = story('many', '2024-01-01', {
      cover: photo('one'),
      body: [
        { type: 'image', image: photo('one') },
        { type: 'paragraph', text: { en: 'x', cn: 'x' } },
        { type: 'image', image: photo('two') },
        { type: 'image', image: photo('three') },
      ],
    })
    expect(newsPhotos(many).map((image) => image.id)).toEqual(['one', 'two', 'three'])
    const inText = story('in-text', '2024-01-01', {
      body: [{ type: 'image', image: photo('only') }],
    })
    expect(newsSummary(inText)).toMatchObject({ excerpt: undefined, image: { id: 'only' } })
    expect(newsPhotos(story('none', '2024-01-01'))).toEqual([])
  })

  it('never frames a story photo wider than the photo itself', () => {
    expect(storyFrameWidth([{ id: 'small', width: 475, height: 295 }])).toBe(475)
    expect(storyFrameWidth([{ id: 'tall', width: 600, height: 900 }])).toBe(1350)
    expect(storyFrameWidth([photo('a'), { id: 'small', width: 475, height: 295 }])).toBe(2400)
  })

  it('writes the date in each language', () => {
    expect(newsDate('2025-07-18', 'en')).toBe('July 18, 2025')
    expect(newsDate('2025-07-18', 'cn')).toBe('2025年7月18日')
  })

  it('keeps each Chinese word of a title on one line and leaves English as written', () => {
    expect(unbrokenTitle('照明设计', 'cn')).toContain('照\u2060明')
    expect(unbrokenTitle('照明设计', 'cn').replaceAll('\u2060', '')).toBe('照明设计')
    expect(unbrokenTitle('Phase II', 'en')).toBe('Phase II')
  })
})
