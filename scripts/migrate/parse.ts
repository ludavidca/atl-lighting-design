import { decodeHTML } from 'entities'
import type { z } from 'zod'
import type { v1File } from './schema.ts'

export interface V1Project {
  key: string
  category: string
  description: string
  images: string[]
  location: string
  year: number
}

interface V1News {
  key: string
  date?: string
  article: string
  images: string[]
}

interface V1Award {
  key: string
  names: string[]
  image: string
}

export interface V1 {
  projects: V1Project[]
  news: V1News[]
  awards: V1Award[]
}

export function parseV1(file: z.infer<typeof v1File>): V1 {
  return {
    projects: Object.entries(file.projects).flatMap(([category, projects]) =>
      Object.entries(projects).map(([key, { description, images, location, time }]) => ({
        key,
        category,
        description: description.trim(),
        images,
        location,
        year: time,
      })),
    ),
    news: Object.entries(file.news).map(([key, { date, article, images }]) => ({
      key,
      date: /\d{4}-\d{2}-\d{2}/.exec(date)?.[0],
      article: article.trim(),
      images,
    })),
    awards: Object.entries(file.awards).map(([key, { awards, image }]) => ({
      key,
      names: awards,
      image,
    })),
  }
}

type Block = { type: 'paragraph'; text: string } | { type: 'image'; src: string }

export interface CnProject {
  id: number
  categoryId: number
  title: string
  paragraphs: string[]
  images: string[]
}

export interface CnNews {
  id: number
  title: string
  date: string
  body: Block[]
  cover?: string
}

export interface CnHonor {
  id: number
  year: number
  title: string
  lines: string[]
  images: string[]
}

const CJK = '\\u3000-\\u303f\\u3400-\\u9fff\\uff00-\\uffef'
const CJK_GAP = new RegExp(`([${CJK}]) (?=[${CJK}])`, 'g')

function plainText(html: string): string {
  return decodeHTML(
    html
      .replace(/\s+/g, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]*>/g, ''),
  )
    .split('\n')
    .map((line) =>
      line
        .replace(/[\s\u3000]+/g, ' ')
        .trim()
        .replace(CJK_GAP, '$1'),
    )
    .filter(Boolean)
    .join('\n')
}

function between(html: string, start: RegExp, end: RegExp): string {
  const from = start.exec(html)
  if (!from) return ''
  const rest = html.slice(from.index + from[0].length)
  const to = end.exec(rest)
  return to ? rest.slice(0, to.index) : rest
}

function blocks(html: string): Block[] {
  const found: Block[] = []
  const parts = html.split(/(<img\b[^>]*>)/i)
  for (const part of parts) {
    const src = /^<img\b[^>]*\bsrc="([^"]+)"/i.exec(part)?.[1]
    if (src) found.push({ type: 'image', src })
    else {
      for (const chunk of part.split(/<\/p>|<p\b[^>]*>|<br\s*\/?>\s*<br\s*\/?>/i)) {
        for (const text of plainText(chunk).split('\n')) {
          if (text) found.push({ type: 'paragraph', text })
        }
      }
    }
  }
  return found
}

const textOf = (html: string, cls: string) =>
  plainText(between(html, new RegExp(`<div class="${cls}"[^>]*>`), /<\/div>/))

export function parseCnCaseList(html: string): Map<number, number> {
  const found = new Map<number, number>()
  for (const [, category, id] of html.matchAll(
    /case-info\.php\?classID=(\d+)&(?:amp;)?id=(\d+)/g,
  )) {
    found.set(Number(id), Number(category))
  }
  return found
}

export function parseCnNewsCovers(html: string): Map<number, string> {
  const found = new Map<number, string>()
  for (const [, id, src] of html.matchAll(
    /about-news-info\.php\?id=(\d+)"[^>]*>\s*<div class="img[^"]*">\s*<div\s+class="bjcover"\s+style="background-image:\s*url\(([^)]+)\)/g,
  ))
    found.set(Number(id), src)
  return found
}

export function parseCnTeamLinks(pages: string[]): number[] {
  const ids = pages.flatMap((html) =>
    [...html.matchAll(/about-team-info\.php\?id=(\d+)/g)].map(([, id]) => Number(id)),
  )
  return [...new Set(ids)].sort((a, b) => a - b)
}

export function parseCnCase(id: number, categoryId: number, html: string): CnProject {
  const mask = between(html, /<div class="case_mask">/, /<footer|<\/body>/)
  const images = [...html.matchAll(/<img class="img-absolute" src="([^"]+)"/g)].map(
    ([, src]) => src,
  )
  const text = between(mask, /<div class="text">/, /<\/div>\s*<\/div>/)
  return {
    id,
    categoryId,
    title: textOf(mask, 'title'),
    paragraphs: blocks(text).flatMap((block) => (block.type === 'paragraph' ? [block.text] : [])),
    images,
  }
}

function page(html: string): string {
  return between(html, /<div class="clearfix danye">/, /<\/div>\s*<\/div>\s*<\/div>/)
}

export function parseCnNews(id: number, html: string): CnNews {
  const body = page(html)
  return {
    id,
    title: textOf(body, 'txt1'),
    date: textOf(body, 'txt2'),
    body: blocks(body.replace(/^[\s\S]*?<div class="txt2">[\s\S]*?<\/div>/, '')),
  }
}

export function parseCnHonor(id: number, html: string): CnHonor {
  const body = page(html)
  const rest = blocks(body.replace(/^[\s\S]*?<div class="txt1"[^>]*>[\s\S]*?<\/div>/, ''))
  return {
    id,
    year: Number(/\d{4}/.exec(textOf(body, 'title2'))?.[0]),
    title: textOf(body, 'txt1'),
    lines: rest.flatMap((block) => (block.type === 'paragraph' ? [block.text] : [])),
    images: rest.flatMap((block) => (block.type === 'image' ? [block.src] : [])),
  }
}
