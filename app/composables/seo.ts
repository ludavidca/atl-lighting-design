import type { Image } from '../../shared/schema/content'
import { LOCALES } from '../../shared/schema/locales'
import { photoPath, photoWidths } from '../../shared/schema/photo-sizes'

const DESCRIPTION_LENGTH = 155
const SHARE_WIDTH = 1200
const NOT_PAGES = new RegExp(`^(/(${LOCALES.join('|')}))?/(admin|dev|_)|/[^/]*\\.[a-z]+$|\\?`)

export function sitemapPaths(routes: Iterable<string>): string[] {
  return [...new Set(routes)].filter((route) => !NOT_PAGES.test(route)).sort()
}

function absoluteUrl(site: string, path: string): string {
  return new URL(path, `${site}/`).href
}

const escapeXml = (value: string) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

export function sitemapXml(site: string, paths: string[]): string {
  const urls = paths.map((path) => `  <url><loc>${escapeXml(absoluteUrl(site, path))}</loc></url>`)
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n')
}

export function robotsTxt(site: string): string {
  return [
    'User-agent: *',
    'Disallow: /admin',
    '',
    `Sitemap: ${absoluteUrl(site, '/sitemap.xml')}`,
    '',
  ].join('\n')
}

export function shortDescription(text: string, length = DESCRIPTION_LENGTH): string {
  const plain = text.replace(/\s+/g, ' ').trim()
  if (plain.length <= length) return plain
  const cut = plain.slice(0, length - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > length * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:，。；：、]+$/u, '')}…`
}

export function shareImageUrl(site: string, image: Image | null | undefined): string {
  if (!image) return absoluteUrl(site, '/share.png')
  const widths = photoWidths(image)
  const width = Math.max(Math.min(...widths), ...widths.filter((size) => size <= SHARE_WIDTH))
  return absoluteUrl(site, photoPath(image, width, 'webp'))
}
