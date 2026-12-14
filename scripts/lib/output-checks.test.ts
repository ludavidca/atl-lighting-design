import { describe, expect, it } from 'vitest'
import {
  findBlockedDomains,
  findBrokenLinks,
  findEditorFields,
  findOversizedImages,
} from './output-checks.ts'

const file = (path: string, text = '', size = text.length) => ({ path, text, size })

describe('T001-2 blocked domains', () => {
  it.each(['fonts.googleapis.com', 'fonts.gstatic.com', 'firebasestorage.googleapis.com'])(
    'catches %s in a public file',
    (domain) => {
      const files = [file('index.html', `<link href="https://${domain}/x">`)]
      expect(findBlockedDomains(files, new Set())).not.toEqual([])
    },
  )

  it('ignores editor files', () => {
    const url = 'https://firebasestorage.googleapis.com'
    const files = [file('_nuxt/editor.js', url), file('admin/index.html', url)]
    expect(findBlockedDomains(files, new Set(['_nuxt/editor.js']))).toEqual([])
  })

  it('allows a link to Google Maps', () => {
    const files = [file('index.html', '<a href="https://maps.google.com/?q=x">')]
    expect(findBlockedDomains(files, new Set())).toEqual([])
  })
})

describe('Google resources', () => {
  const found = (html: string) => findBlockedDomains([file('index.html', html)], new Set())

  it.each([
    '<iframe src="https://www.google.com/maps/embed?pb=1">',
    '<iframe src="https://maps.google.com/maps?q=x&amp;output=embed">',
    '<script src="//www.google.com/x.js">',
    '<img src="https://maps.google.ca/staticmap">',
  ])('fails: %s', (html) => {
    expect(found(html)).not.toEqual([])
  })

  it('fails on an embed address inside a script', () => {
    const files = [file('_nuxt/a.js', 'f.src="https://www.google.com/maps/embed?pb=1"')]
    expect(findBlockedDomains(files, new Set())).not.toEqual([])
  })

  it('allows plain map links', () => {
    expect(found('<a href="https://www.google.com/maps/place/Calgary">')).toEqual([])
  })
})

describe('T001-3 image size', () => {
  it('fails at 801 KB and passes at 799 KB', () => {
    expect(findOversizedImages([file('a.jpg', '', 801 * 1024)])).toEqual(['a.jpg is 801 KB'])
    expect(findOversizedImages([file('a.jpg', '', 799 * 1024)])).toEqual([])
  })
})

describe('broken links', () => {
  const pages = [
    file('cn/index.html'),
    file('admin/index.html'),
    file('_nuxt/a.css'),
    file('x.png'),
  ]
  const broken = (html: string) => findBrokenLinks([file('index.html', html), ...pages])

  it('accepts pages, assets, anchors, queries and outside addresses', () => {
    const html = [
      '<a href="/">',
      '<a href="/cn/">',
      '<a href="/admin?x=1#top">',
      '<a href="#main">',
      '<a href="mailto:a@b.c">',
      '<a href="https://example.com/no">',
      '<link href="/_nuxt/a.css">',
      '<img src="x.png" srcset="/x.png 1x, /x.png 2x">',
      '<script type="module">const a = \'<a href="/in-script">\'</script>',
    ].join('')
    expect(broken(html)).toEqual([])
  })

  it('reports a missing page, image and stylesheet asset', () => {
    expect(broken('<a href="/nope"><img src="/gone.jpg">')).toHaveLength(2)
    expect(findBrokenLinks([file('_nuxt/a.css', 'a{background:url("/gone.png")}')])).toHaveLength(1)
  })
})

describe('T008-9 editor-only fields', () => {
  it('fails on a public page or data file that carries one, and ignores the editor and quoted text', () => {
    const files = [
      file('projects/a/_payload.json', '[{"slug":1,"machineTranslated":2}]'),
      file('news/index.html', '<script>{"source":{"cn":3}}</script><picture><source srcset="x">'),
      file('admin/index.html', '"machineTranslated":[]'),
      file('index.html', '<source type="image/avif">'),
      file('about/_payload.json', '["a page that quotes \\"source\\": in its text"]'),
    ]
    expect(findEditorFields(files, new Set())).toEqual([
      'projects/a/_payload.json contains the editor-only field machineTranslated',
      'news/index.html contains the editor-only field source',
    ])
  })
})
