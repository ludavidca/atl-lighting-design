import type { Image, News, Text } from '../../../../shared/schema/content'
import { readFile, writeFile, type Draft } from './draft'
import { slugFromName } from './editing'
import { moveItem, removeAt, replaceAt, withoutMark } from './lists'

type Block = News['body'][number]
export type NewsFile = Omit<News, 'hidden' | 'machineTranslated'> & {
  hidden?: boolean
  machineTranslated?: string[]
}

const NEWS = /^news\/([^/]+)\.json$/
const NEW_ARTICLE = 'new-article'
export const newsPath = (slug: string) => `news/${slug}.json`

export function listNews(draft: Draft): NewsFile[] {
  return [...new Set([...Object.keys(draft.base.files), ...Object.keys(draft.edits)])]
    .filter((path) => NEWS.test(path))
    .map((path) => readFile(draft, path) as NewsFile | null)
    .filter((item): item is NewsFile => item !== null)
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))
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
  const blank = { en: '', cn: '' }
  const article: NewsFile = {
    slug,
    date: today,
    title: blank,
    body: [{ type: 'paragraph', text: blank }],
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
  if (draft.base.files[newsPath(slug)] !== undefined) return writeFile(draft, newsPath(slug), null)
  const { [newsPath(slug)]: _gone, ...edits } = draft.edits
  return { ...draft, edits }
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
  const slug = slugFromName(name, others, NEW_ARTICLE)
  if (slug === from) return { draft, slug }
  return { draft: writeFile(deleteNews(draft, from), newsPath(slug), { ...article, slug }), slug }
}

export function setTitle(article: NewsFile, lang: keyof Text, value: string): NewsFile {
  return {
    ...article,
    title: { ...article.title, [lang]: value },
    ...(article.machineTranslated && {
      machineTranslated: withoutMark(article.machineTranslated, `title.${lang}`),
    }),
  }
}

export function setParagraph(
  article: NewsFile,
  index: number,
  lang: keyof Text,
  value: string,
): NewsFile {
  const block = article.body[index]
  if (block?.type !== 'paragraph') return article
  return {
    ...article,
    body: replaceAt(article.body, index, { ...block, text: { ...block.text, [lang]: value } }),
    ...(article.machineTranslated && {
      machineTranslated: withoutMark(
        article.machineTranslated,
        `body.${String(index)}.text.${lang}`,
      ),
    }),
  }
}

export function confirmNewsTranslation(article: NewsFile, path: string): NewsFile {
  return { ...article, machineTranslated: withoutMark(article.machineTranslated, path) }
}

function shiftMarks(article: NewsFile, order: number[]): string[] | undefined {
  if (!article.machineTranslated) return undefined
  return article.machineTranslated.flatMap((mark) => {
    const found = /^body\.(\d+)\.(.+)$/.exec(mark)
    if (!found) return [mark]
    const to = order.indexOf(Number(found[1]))
    return to === -1 ? [] : [`body.${String(to)}.${found[2] ?? ''}`]
  })
}

function reorder(article: NewsFile, body: Block[], order: number[]): NewsFile {
  const marks = shiftMarks(article, order)
  return { ...article, body, ...(marks && { machineTranslated: marks }) }
}

export function addParagraph(article: NewsFile): NewsFile {
  return { ...article, body: [...article.body, { type: 'paragraph', text: { en: '', cn: '' } }] }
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
  if (removed?.type !== 'image' || next.cover?.id !== removed.image.id) return next
  const { cover: _old, ...rest } = next
  const cover = next.body.find((block) => block.type === 'image')
  return cover?.type === 'image' ? { ...rest, cover: cover.image } : rest
}

export function addNewsPhoto(article: NewsFile, image: Image): NewsFile {
  const known = article.body.some((block) => block.type === 'image' && block.image.id === image.id)
  const body: Block[] = known ? article.body : [...article.body, { type: 'image', image }]
  return { ...article, body, cover: article.cover ?? image }
}
