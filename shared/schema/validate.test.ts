import { readdirSync, readFileSync } from 'node:fs'
import { join, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { validateContent } from './validate.ts'

type Json = Record<string, unknown>
type Files = Record<string, unknown>

const root = 'tests/fixtures/content'
const fixtures = (): Files =>
  Object.fromEntries(
    readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((name) => name.endsWith('.json'))
      .map((name) => [
        name.split(sep).join('/'),
        JSON.parse(readFileSync(join(root, name), 'utf8')),
      ]),
  )

const asText = (files: Files) =>
  Object.fromEntries(Object.entries(files).map(([path, value]) => [path, JSON.stringify(value)]))

function check(
  change: (files: Files) => void = () => {},
  photos: ReadonlySet<string> | 'skip' = 'skip',
) {
  const files = fixtures()
  change(files)
  return validateContent(asText(files), { photos })
}

const where = (problems: { file: string; field: string }[]) =>
  problems.map((p) => `${p.file} ${p.field}`)
const at = (files: Files, path: string) => files[path] as Json
const hotel = (files: Files) => at(files, 'projects/fangxia-hotel.json')
const award = (files: Files) => (at(files, 'awards.json').awards as Json[])[0] as Json
const office = (files: Files) => (files['offices.json'] as Json[])[0] as Json
const photo = (id: string, width = 800, height = 600) => ({ id, width, height })

const H = 'projects/fangxia-hotel.json'

describe('T002-1 valid content', () => {
  it('passes, warning only about a project with no year or description', () => {
    const report = check()
    expect(report.errors).toEqual([])
    expect(where(report.warnings)).toEqual([
      'projects/han-culture-museum.json year',
      'projects/han-culture-museum.json description',
    ])
  })

  it('has a fixture for every content type', () => {
    const paths = Object.keys(fixtures())
    for (const type of [
      'categories',
      'offices',
      'order',
      'awards',
      'projects/',
      'news/',
      'pages/home',
      'pages/contact',
      'pages/site',
    ]) {
      expect(paths.some((path) => path.startsWith(type))).toBe(true)
    }
  })
})

describe('T002-2 both languages', () => {
  it.each([
    ['title without Chinese', (f: Files) => (hotel(f).title = { en: 'Hotel' }), `${H} title.cn`],
    [
      'location of spaces',
      (f: Files) => (hotel(f).location = { en: 'Wuxi', cn: '   ' }),
      `${H} location.cn`,
    ],
    [
      'description in one language',
      (f: Files) => (hotel(f).description = { en: 'Only English.' }),
      `${H} description.cn`,
    ],
    ['no location', (f: Files) => delete hotel(f).location, `${H} location`],
    [
      'footer without Chinese',
      (f: Files) => (at(f, 'pages/site.json').footer = { en: '©' }),
      'pages/site.json footer.cn',
    ],
  ])('%s fails', (_, change, expected) => {
    expect(where(check(change).errors)).toEqual([expected])
  })
})

describe('T011-4 page titles', () => {
  const story = (files: Files) => at(files, 'news/hills-of-light.json')
  const other = 'projects/bodu-east-lane.json'
  const title = { en: 'Fangxia  Hotel', cn: '另一个' }

  it('two projects, or two stories, with the same title are both reported', () => {
    const report = check((files) => (at(files, other).title = title))
    expect(where(report.errors)).toEqual([`${other} title.en`, `${H} title.en`])
    const news = check(
      (files) => (story(files).title = at(files, 'news/ies-awards-2026.json').title),
    )
    expect(news.errors).toHaveLength(4)
  })

  it('a project and a story may share a title, and so may a hidden project', () => {
    expect(check((files) => (story(files).title = hotel(files).title)).errors).toEqual([])
    const hidden = check((files) => {
      at(files, other).title = title
      at(files, other).hidden = true
    })
    expect(hidden.errors).toEqual([])
  })
})

describe('T002-3 categories', () => {
  it.each([
    ['unknown', (f: Files) => (hotel(f).category = 'museum'), `${H} category`],
    ['two', (f: Files) => (hotel(f).category = ['hospitality', 'commercial']), `${H} category`],
    [
      'deleted while in use',
      (f: Files) => (f['categories.json'] = (f['categories.json'] as Json[]).slice(0, 3)),
      `${H} category`,
    ],
    [
      'duplicate id',
      (f: Files) =>
        (f['categories.json'] = [
          ...(f['categories.json'] as Json[]),
          { id: 'commercial', name: { en: 'Office', cn: '办公' } },
        ]),
      'categories.json 4.id',
    ],
  ])('%s category fails', (_, change, expected) => {
    expect(where(check(change).errors)).toEqual([expected])
  })
})

describe('T002-4 project fields, slugs and order', () => {
  it.each([
    ['year 1989', (f: Files) => (hotel(f).year = 1989), `${H} year`],
    ['year 2020.5', (f: Files) => (hotel(f).year = 2020.5), `${H} year`],
    ['no cover', (f: Files) => delete hotel(f).cover, `${H} cover`],
    ['no images', (f: Files) => (hotel(f).images = []), `${H} images`],
    ['an unknown field', (f: Files) => (hotel(f).descripton = {}), `${H} descripton`],
    ['a slug with a space', (f: Files) => (hotel(f).slug = 'fangxia hotel'), `${H} slug`],
    ['a slug unlike the file name', (f: Files) => (hotel(f).slug = 'fangxia'), `${H} slug`],
    [
      'missing from order',
      (f: Files) => (f['order.json'] = { none: ['han-culture-museum'] }),
      'order.json fangxia-hotel',
    ],
    [
      'ordered under the wrong year',
      (f: Files) => (f['order.json'] = { '2020': ['fangxia-hotel'], none: ['han-culture-museum'] }),
      'order.json 2020.0',
    ],
    [
      'ordered twice',
      (f: Files) => (at(f, 'order.json').none = ['han-culture-museum', 'han-culture-museum']),
      'order.json none.1',
    ],
    [
      'an order key that is not a year',
      (f: Files) => (at(f, 'order.json').later = []),
      'order.json later',
    ],
  ])('%s fails', (_, change, expected) => {
    expect(where(check(change).errors)).toContain(expected)
  })

  it('a duplicate slug is reported on the second file', () => {
    const report = check(
      (f) => (f['projects/zz.json'] = { ...hotel(f), title: { en: 'Copy', cn: '副本' } }),
    )
    expect(where(report.errors)).toEqual([
      'order.json zz',
      'projects/zz.json slug',
      'projects/zz.json slug',
    ])
  })
})

describe('T002-5 references', () => {
  it.each([
    [
      'an award linking a missing project',
      (f: Files) => (award(f).projects = ['ghost']),
      'awards.json awards.0.projects.0',
    ],
    [
      'an award linking a project twice',
      (f: Files) => (award(f).projects = ['fangxia-hotel', 'fangxia-hotel']),
      'awards.json awards.0.projects.1',
    ],
    [
      'an award with a missing body',
      (f: Files) => (award(f).body = 'aald'),
      'awards.json awards.0.body',
    ],
    [
      'a slide linking a missing project',
      (f: Files) => (((at(f, 'pages/home.json').slides as Json[])[0] as Json).project = 'ghost'),
      'pages/home.json slides.0.project',
    ],
  ])('%s fails', (_, change, expected) => {
    expect(where(check(change).errors)).toEqual([expected])
  })

  it('links to a hidden project warn', () => {
    const report = check((f) => (hotel(f).hidden = true))
    expect(report.errors).toEqual([])
    expect(where(report.warnings)).toContain('pages/home.json slides.0.project')
    expect(where(report.warnings)).toContain('awards.json awards.0.projects.0')
  })

  it('photos that were not uploaded fail, unless the check is skipped', () => {
    const uploaded = new Set([
      '3f9a1c0e7b2d4a61',
      'b81e6d2c9a4f7035',
      '9c4d2b7a1e6f3058',
      'e27c5a9f0d3b1864',
      'd4c8f1a2b6e09375',
      '6a0f3e9b2c7d1485',
      'c3a7e1d9f5b20864',
      '8b2e6d1f0a9c4e57',
      '2d8f4b6a0e1c9573',
      '4b8e2f6a0c1d9357',
      '5c9f3a7b1d2e0468',
      '6d0a4b8c2e3f1579',
      '7e1b5c9d3f4a2680',
      '8f2c6d0e4a5b3791',
      '9a3d7e1f5b6c4802',
      'ab4e8f2a6c7d5913',
    ])
    expect(where(check(() => {}, uploaded).errors)).toEqual([
      'offices.json 0.photo',
      'news/ies-awards-2026.json cover',
      'news/ies-awards-2026.json body.1.image',
      'pages/home.json designer.photo',
    ])
    expect(check(() => {}, 'skip').errors).toEqual([])
  })
})

describe('T002-6 images', () => {
  it.each([
    ['a crop past the edge', { crop: { x: 100, y: 0, width: 701, height: 600 } }, false],
    [
      'a crop fitting only before rotating',
      { rotate: 90, crop: { x: 0, y: 0, width: 800, height: 600 } },
      false,
    ],
    [
      'a crop fitting after rotating',
      { rotate: 90, crop: { x: 0, y: 0, width: 600, height: 800 } },
      true,
    ],
    ['a fractional crop', { crop: { x: 0.5, y: 0, width: 10, height: 10 } }, false],
    ['rotation by 45', { rotate: 45 }, false],
    ['focus outside 0 to 1', { focus: { x: 1.2, y: 0 } }, false],
    ['an id with a slash', { id: '../a' }, false],
  ])('%s: valid is %s', (_, change, valid) => {
    const report = check((f) => (hotel(f).cover = { ...photo('a1'), ...change }))
    expect(report.errors.length === 0).toBe(valid)
  })
})

describe('T002-7 and T002-8 text', () => {
  it.each([
    ['a script tag stays text', '<script>alert(1)</script>', true],
    ['only a zero-width space', '​', false],
    ['a control character', 'Ho\u0007tel', false],
    ['a damaged character', '国联办\uFFFD\uFFFD', false],
    ['a line break in a title', 'Fangxia\nHotel', false],
    ['an HTML entity', 'Fangxia &mdash; Inn', false],
    ['an ampersand on its own', 'Light & Space', true],
  ])('%s', (_, en, valid) => {
    expect(check((f) => (hotel(f).title = { en, cn: '酒店' })).errors.length === 0).toBe(valid)
  })

  it('a line break is allowed in body text and addresses', () => {
    const report = check((f) => {
      hotel(f).description = { en: 'One.\n\nTwo.', cn: '一。\n\n二。' }
      office(f).address = { en: 'Line 1\nLine 2', cn: '上海\n黄浦区' }
    })
    expect(report.errors).toEqual([])
  })

  it.each([
    ['year as text', (f: Files) => (hotel(f).year = '2020'), 'Expected a number', '应为数字'],
    [
      'hidden as text',
      (f: Files) => (hotel(f).hidden = 'yes'),
      'Expected true or false',
      '应为是或否',
    ],
    ['a missing title', (f: Files) => delete hotel(f).title, 'Required', '必填'],
    [
      'an unknown news block',
      (f: Files) => (at(f, 'news/ies-awards-2026.json').body = [{ type: 'html' }]),
      'Not one of the allowed kinds',
      '不是允许的类型',
    ],
    [
      'a bad date',
      (f: Files) => (at(f, 'news/ies-awards-2026.json').date = '2023-02-29'),
      'Not a valid date',
      '格式无效（date）',
    ],
    [
      'a bad map',
      (f: Files) => (office(f).map = 'baidu'),
      'Choose one of: google, amap',
      '请选择：google、amap',
    ],
    [
      'an award result other than won or shortlisted',
      (f: Files) => (award(f).result = 'winner'),
      'Choose one of: won, shortlisted',
      '请选择：won、shortlisted',
    ],
    [
      'a bad email',
      (f: Files) => (office(f).email = 'info'),
      'Not a valid email',
      '格式无效（email）',
    ],
    [
      'an award body without international',
      (f: Files) => delete ((at(f, 'awards.json').bodies as Json[])[0] as Json).international,
      'Required',
      '必填',
    ],
    [
      'an extra key on a news image block',
      (f: Files) =>
        (((at(f, 'news/ies-awards-2026.json').body as Json[])[1] as Json).caption = 'x'),
      'Unknown field',
      '未知字段',
    ],
    [
      'a translated field that does not exist',
      (f: Files) => (hotel(f).machineTranslated = ['titel.en']),
      'Not a text field',
      '不是文本字段',
    ],
  ])('%s gives the message in both languages', (_, change, en, cn) => {
    expect(check(change).errors[0]?.message).toEqual({ en, cn })
  })

  it.each([
    ['a missing file', (f: Files) => delete f['pages/site.json']],
    ['an unknown file', (f: Files) => (f['notes.txt'] = 'x')],
    ['a list in place of an object', (f: Files) => (f['pages/site.json'] = [])],
  ])('%s names the file in both languages', (_, change) => {
    const [error] = check(change).errors
    expect(error?.file).toMatch(/\w/)
    expect(error?.message.cn).toMatch(/[一-鿿]/)
  })
})

describe('hostile content', () => {
  it('is refused without throwing: bad JSON, prototype keys, and oversized, overdeep or overmany content', () => {
    const files = asText(fixtures())
    const run = (extra: Record<string, string>) =>
      validateContent({ ...files, ...extra }, { photos: 'skip' })
    const text = (en: string) => `{"tabTitle":{"en":"${en}","cn":"x"},"footer":{"en":"x","cn":"x"}}`

    expect(where(run({ 'pages/site.json': '{"tabTitle":' }).errors)).toEqual(['pages/site.json '])
    expect(where(run({ 'pages/site.json': '{"__proto__":{}}' }).errors)).toEqual([
      'pages/site.json __proto__',
    ])
    expect(where(run({ 'pages/site.json': '['.repeat(5000) + ']'.repeat(5000) }).errors)).toEqual([
      'pages/site.json ',
    ])
    expect(where(run({ 'pages/site.json': text('灯'.repeat(90_000)) }).errors)).toEqual([
      'pages/site.json ',
    ])
    expect(where(run({ 'pages/site.json': text('x'.repeat(301)) }).errors)).toEqual([
      'pages/site.json tabTitle.en',
    ])

    const many = Object.fromEntries(
      Array.from({ length: 2001 }, (_, i) => [`news/n${String(i)}.json`, '{}']),
    )
    expect(where(run(many).errors)).toEqual(['* '])

    const keys = Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`k${String(i)}`, 0]))
    const capped = run({
      [`${'x'.repeat(500)}.json`]: '{}',
      'pages/site.json': JSON.stringify(keys),
    }).errors
    expect(capped).toHaveLength(201)
    expect(Math.max(...capped.map((p) => p.file.length))).toBe(200)
  })
})
