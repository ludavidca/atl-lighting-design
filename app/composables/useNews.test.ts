import { describe, expect, it } from 'vitest'
import type { News } from '../../shared/schema/content'
import { newsDate, newsLayout, newsNeighbours, newsPhotos, newestFirst } from './useNews'

const photo = (id: string) => ({ id, width: 2400, height: 1600 })
const story = (slug: string, date: string, extra: Partial<News> = {}): News => ({
  slug,
  date,
  title: { en: slug, cn: slug },
  body: [{ type: 'paragraph', text: { en: `${slug} text`, cn: `${slug} 正文` } }],
  hidden: false,
  machineTranslated: [],
  ...extra,
})

describe('news', () => {
  it('T009-1 lists newest first, so changing a date re-sorts the list', () => {
    const list = [story('a', '2024-03-01'), story('b', '2025-01-09'), story('c', '2019-06-21')]
    expect(newestFirst(list).map((item) => item.slug)).toEqual(['b', 'a', 'c'])
    list[2]!.date = '2026-01-01'
    expect(newestFirst(list).map((item) => item.slug)).toEqual(['c', 'b', 'a'])
  })

  it('links each story to the next newer and older one', () => {
    const list = [story('new', '2025-01-01'), story('old', '2023-01-01')]
    expect(newsNeighbours(list, 'new')).toEqual({ newer: undefined, older: list[1] })
    expect(newsNeighbours(list, 'old')).toEqual({ newer: list[0], older: undefined })
  })

  it('splits the list into one lead, three cards and rows', () => {
    const list = ['a', 'b', 'c', 'd', 'e', 'f'].map((slug, n) => story(slug, `202${9 - n}-01-01`))
    const { lead, cards, rows } = newsLayout(list)
    expect(lead?.slug).toBe('a')
    expect(cards.map((item) => item.slug)).toEqual(['b', 'c', 'd'])
    expect(rows.map((item) => item.slug)).toEqual(['e', 'f'])
    expect(newsLayout([])).toEqual({ lead: undefined, cards: [], rows: [] })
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
    expect(newsPhotos(inText).map((image) => image.id)).toEqual(['only'])
    expect(newsPhotos(story('none', '2024-01-01'))).toEqual([])
  })

  it('writes the date in each language', () => {
    expect(newsDate('2025-07-18', 'en')).toBe('July 18, 2025')
    expect(newsDate('2025-07-18', 'cn')).toBe('2025年7月18日')
  })
})
