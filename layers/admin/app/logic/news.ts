import { newestFirst, newsPhotos } from '../../../../app/composables/useNews'
import type { Image, News } from '../../../../shared/schema/content'
import { readFile, writeFile, type Draft, type Draftable } from './draft'
import { slugFromName } from './editing'
import { RESERVED_SLUGS } from '../../../../shared/schema/reservedSlugs'
import { moveItem, removeAt } from './lists'
import { blank, typed, type Side } from './text'

type Block = News['body'][number]
export type NewsFile = Draftable<News, 'hidden' | 'machineTranslated' | 'source'>

const NEWS = /^news\/([^/]+)\.json$/
const NEW_ARTICLE = 'new-article'
export const newsPath = (slug: string) => `news/${slug}.json`

const twoDigits = (value: number) => String(value).padStart(2, '0')

export const localDay = (now: Date) =>
  `${String(now.getFullYear())}-${twoDigits(now.getMonth() + 1)}-${twoDigits(now.getDate())}`

export function listNews(draft: Draft): NewsFile[] {
  const paths = new Set([...Object.keys(draft.base.files), ...Object.keys(draft.edits)])
  return newestFirst(
    [...paths]
      .filter((path) => NEWS.test(path))
      .map((path) => readFile(draft, path) as NewsFile | null)
      .filter((item): item is NewsFile => item !== null),
  )
}

export function findNews(draft: Draft, slug: string): NewsFile | undefined {
  return (readFile(draft, newsPath(slug)) as NewsFile | null) ?? undefined
}

export function addNews(draft: Draft, today: string): { draft: Draft; slug: string } {
  const slug = slugFromName(
    '',
    listNews(draft).map((item) => item.slug),
    NEW_ARTICLE,
  )
  const article: NewsFile = {
    slug,
    date: today,
    title: blank(),
    body: [{ type: 'paragraph', text: blank() }],
  }
  return { draft: writeFile(draft, newsPath(slug), article), slug }
}

export function updateNews(
  draft: Draft,
  slug: string,
  change: (article: NewsFile) => NewsFile,
): Draft {
  const article = findNews(draft, slug)
  return article ? writeFile(draft, newsPath(slug), change(article)) : draft
}

export function deleteNews(draft: Draft, slug: string): Draft {
  return writeFile(draft, newsPath(slug), null)
}

export function renameNews(
  draft: Draft,
  from: string,
  name: string,
): { draft: Draft; slug: string } {
  const article = findNews(draft, from)
  if (!article || draft.base.files[newsPath(from)] !== undefined) return { draft, slug: from }
  const others = listNews(draft)
    .map((item) => item.slug)
    .filter((slug) => slug !== from)
  const slug = slugFromName(name, [...others, ...RESERVED_SLUGS.news], NEW_ARTICLE)
  if (slug === from) return { draft, slug }
  return { draft: writeFile(deleteNews(draft, from), newsPath(slug), { ...article, slug }), slug }
}

export function confirmNewsTranslation(article: NewsFile, path: string): NewsFile {
  const { machineTranslated: marks } = article
  return marks ? { ...article, machineTranslated: marks.filter((mark) => mark !== path) } : article
}

export function setTitle(article: NewsFile, side: Side, value: string): NewsFile {
  const title = typed(article.title, side, value)
  return confirmNewsTranslation({ ...article, title }, `title.${side}`)
}

export function setParagraph(
  article: NewsFile,
  index: number,
  side: Side,
  value: string,
): NewsFile {
  const body = article.body.map((block, at) =>
    at === index && block.type === 'paragraph'
      ? { ...block, text: typed(block.text, side, value) }
      : block,
  )
  return confirmNewsTranslation({ ...article, body }, `body.${String(index)}.text.${side}`)
}

function shiftMarks(marks: string[], order: number[]): string[] {
  return marks.flatMap((mark) => {
    const [field, index, ...rest] = mark.split('.')
    if (field !== 'body') return [mark]
    const to = order.indexOf(Number(index))
    return to === -1 ? [] : [['body', String(to), ...rest].join('.')]
  })
}

function reorder(article: NewsFile, body: Block[], order: number[]): NewsFile {
  const { machineTranslated: marks } = article
  return { ...article, body, ...(marks && { machineTranslated: shiftMarks(marks, order) }) }
}

export function addParagraph(article: NewsFile): NewsFile {
  return { ...article, body: [...article.body, { type: 'paragraph', text: blank() }] }
}

export function moveBlock(article: NewsFile, from: number, to: number): NewsFile {
  const order = moveItem(
    article.body.map((_, index) => index),
    from,
    to,
  )
  return reorder(article, moveItem(article.body, from, to), order)
}

export function removeBlock(article: NewsFile, index: number): NewsFile {
  const order = removeAt(
    article.body.map((_, at) => at),
    index,
  )
  const removed = article.body[index]
  const next = reorder(article, removeAt(article.body, index), order)
  if (removed?.type !== 'image' || removed.image.id !== next.cover?.id) return next
  const { cover: _old, ...rest } = next
  const [cover] = newsPhotos(rest)
  return cover ? { ...rest, cover } : rest
}

export function addNewsPhoto(article: NewsFile, image: Image): NewsFile {
  const known = article.body.some((block) => block.type === 'image' && block.image.id === image.id)
  const body: Block[] = known ? article.body : [...article.body, { type: 'image', image }]
  return { ...article, body, cover: article.cover ?? image }
}
