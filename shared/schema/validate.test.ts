import { describe, expect, it } from 'vitest'
import { asText, photo, project, validFiles } from './test-content.ts'
import { validateContent, type Problem } from './validate.ts'

type Files = Record<string, unknown>

function check(
  change: (files: Files) => void = () => {},
  photos: ReadonlySet<string> | 'skip' = 'skip',
) {
  const files = validFiles()
  change(files)
  return validateContent(asText(files), { photos })
}

const where = (problems: Problem[]) => problems.map((p) => `${p.file} ${p.field}`)

function at(files: Files, path: string): Record<string, unknown> {
  return files[path] as Record<string, unknown>
}

function awardList(files: Files): Record<string, unknown>[] {
  return at(files, 'awards.json').awards as Record<string, unknown>[]
}

const firstAward = (files: Files) => awardList(files)[0] as Record<string, unknown>

const firstOffice = (files: Files) =>
  (files['offices.json'] as Record<string, unknown>[])[0] as Record<string, unknown>

describe('T002-1 a valid set', () => {
  it('passes with only the expected warnings', () => {
    const report = check()
    expect(report.errors).toEqual([])
    expect(where(report.warnings)).toEqual(['projects/zh-8.json year'])
  })

  it('warns once for a missing description and once for a missing year', () => {
    const report = check((files) => {
      files['projects/zh-8.json'] = project('zh-8', {
        year: undefined,
        description: undefined,
        category: 'commercial',
      })
    })
    expect(report.errors).toEqual([])
    expect(where(report.warnings)).toEqual([
      'projects/zh-8.json year',
      'projects/zh-8.json description',
    ])
  })

  it('accepts an empty news body, hidden items and a project sharing a slug with news', () => {
    const report = check((files) => {
      at(files, 'news/ies-2023.json').body = []
      at(files, 'projects/zh-8.json').hidden = true
      files['news/zh-8.json'] = { ...at(files, 'news/ies-2023.json'), slug: 'zh-8' }
    })
    expect(report.errors).toEqual([])
  })
})

describe('T002-2 both languages', () => {
  it.each([
    ['title', { en: 'Hotel' }],
    ['title', { cn: '酒店' }],
    ['title', { en: 'Hotel', cn: '   ' }],
    ['title', { en: 'Hotel', cn: '\u200b' }],
    ['location', { en: 'Hangzhou, China' }],
    ['location', undefined],
    ['description', { en: 'Only English.' }],
  ])('%s set to %j fails', (field, value) => {
    const report = check((files) => {
      at(files, 'projects/fangxia-hotel.json')[field] = value
    })
    expect(where(report.errors)[0]).toMatch(new RegExp(`^projects/fangxia-hotel.json ${field}`))
  })

  it('a text in office, page or award fails without Chinese', () => {
    const report = check((files) => {
      at(files, 'pages/site.json').footer = { en: '© ATL' }
    })
    expect(where(report.errors)).toEqual(['pages/site.json footer.cn'])
  })
})

describe('T002-3 categories', () => {
  it.each([
    ['unknown', 'museum'],
    ['missing', undefined],
    ['two', ['hospitality', 'commercial']],
  ])('%s category fails', (_, category) => {
    const report = check((files) => {
      at(files, 'projects/fangxia-hotel.json').category = category
    })
    expect(where(report.errors)).toEqual(['projects/fangxia-hotel.json category'])
  })

  it('deleting a category in use fails on the project that uses it', () => {
    const report = check((files) => {
      files['categories.json'] = [{ id: 'hospitality', name: { en: 'Hospitality', cn: '酒店' } }]
    })
    expect(where(report.errors)).toEqual(['projects/zh-8.json category'])
  })

  it('duplicate ids fail in categories, offices, bodies and awards', () => {
    const report = check((files) => {
      const categories = files['categories.json'] as unknown[]
      categories.push(categories[0])
      const offices = files['offices.json'] as unknown[]
      offices.push(offices[0])
      const awards = at(files, 'awards.json')
      ;(awards.bodies as unknown[]).push((awards.bodies as unknown[])[0])
      awardList(files).push(firstAward(files))
    })
    expect(where(report.errors)).toEqual([
      'categories.json 2.id',
      'offices.json 1.id',
      'awards.json bodies.1.id',
      'awards.json awards.1.id',
    ])
  })
})

describe('T002-4 slugs, years, photos and order', () => {
  it('a duplicate project slug fails', () => {
    const report = check((files) => {
      files['projects/copy.json'] = project('fangxia-hotel')
    })
    expect(where(report.errors)).toContain('projects/copy.json slug')
  })

  it('a duplicate news slug fails', () => {
    const report = check((files) => {
      files['news/copy.json'] = at(files, 'news/ies-2023.json')
    })
    expect(where(report.errors)).toContain('news/copy.json slug')
  })

  it.each(['fangxia hotel', 'fangxia/hotel', 'Fangxia', '-fangxia', 'fangxia-', 'a--b', ''])(
    'slug %j fails',
    (slug) => {
      const report = check((files) => {
        at(files, 'projects/fangxia-hotel.json').slug = slug
      })
      expect(where(report.errors)).toContain('projects/fangxia-hotel.json slug')
    },
  )

  it('a file name that does not match the slug fails', () => {
    const report = check((files) => {
      files['projects/other.json'] = files['projects/fangxia-hotel.json']
      delete files['projects/fangxia-hotel.json']
    })
    expect(where(report.errors)).toContain('projects/other.json slug')
  })

  it.each([1989, 2101, 2020.5, '2020'])('year %j fails', (year) => {
    const report = check((files) => {
      at(files, 'projects/fangxia-hotel.json').year = year
    })
    expect(where(report.errors)[0]).toBe('projects/fangxia-hotel.json year')
  })

  it.each([1990, 2100])('year %j passes', (year) => {
    const report = check((files) => {
      at(files, 'projects/fangxia-hotel.json').year = year
      files['order.json'] = { [year]: ['fangxia-hotel'], none: ['zh-8'] }
    })
    expect(report.errors).toEqual([])
  })

  it.each([
    ['cover', undefined],
    ['images', []],
    ['images', undefined],
  ])('%s set to %j fails', (field, value) => {
    const report = check((files) => {
      at(files, 'projects/fangxia-hotel.json')[field] = value
    })
    expect(where(report.errors)).toEqual([`projects/fangxia-hotel.json ${field}`])
  })

  it('an unknown field fails', () => {
    const report = check((files) => {
      at(files, 'projects/fangxia-hotel.json').descripton = { en: 'x', cn: 'x' }
    })
    expect(where(report.errors)).toEqual(['projects/fangxia-hotel.json descripton'])
  })

  it.each([
    ['missing from order', { '2020': [], none: ['zh-8'] }, 'order.json fangxia-hotel'],
    [
      'listed twice',
      { '2020': ['fangxia-hotel', 'fangxia-hotel'], none: ['zh-8'] },
      'order.json 2020.1',
    ],
    ['under the wrong year', { '2021': ['fangxia-hotel'], none: ['zh-8'] }, 'order.json 2021.0'],
    ['under none with a year', { none: ['zh-8', 'fangxia-hotel'] }, 'order.json none.1'],
    ['unknown', { '2020': ['fangxia-hotel', 'ghost'], none: ['zh-8'] }, 'order.json 2020.1'],
    ['bad key', { '2020': ['fangxia-hotel'], none: ['zh-8'], later: [] }, 'order.json later'],
    [
      'prototype key',
      JSON.parse('{"2020":["fangxia-hotel"],"none":["zh-8"],"__proto__":[]}'),
      'order.json __proto__',
    ],
  ])('a project %s fails', (_, order, expected) => {
    const report = check((files) => {
      files['order.json'] = order
    })
    expect(where(report.errors)).toContain(expected)
  })

  it('an empty year list passes', () => {
    const report = check((files) => {
      files['order.json'] = { '2020': ['fangxia-hotel'], '2019': [], none: ['zh-8'] }
    })
    expect(report.errors).toEqual([])
  })
})

describe('T002-5 references', () => {
  it('an award pointing at a missing project or body fails', () => {
    const report = check((files) => {
      firstAward(files).projects = ['ghost']
      firstAward(files).body = 'cies'
    })
    expect(where(report.errors)).toEqual([
      'awards.json awards.0.body',
      'awards.json awards.0.projects.0',
    ])
  })

  it('deleting a body in use fails', () => {
    const report = check((files) => {
      at(files, 'awards.json').bodies = []
    })
    expect(where(report.errors)).toEqual(['awards.json awards.0.body'])
  })

  it('a slide pointing at a missing project fails; a slide with no project passes', () => {
    const report = check((files) => {
      const home = at(files, 'pages/home.json')
      home.slides = [{ image: photo(), project: 'ghost' }, { image: photo() }]
    })
    expect(where(report.errors)).toEqual(['pages/home.json slides.0.project'])
  })

  it('no slides fails', () => {
    const report = check((files) => {
      at(files, 'pages/home.json').slides = []
    })
    expect(where(report.errors)).toEqual(['pages/home.json slides'])
  })

  it('a slide or award linking a hidden project warns', () => {
    const report = check((files) => {
      at(files, 'projects/fangxia-hotel.json').hidden = true
    })
    expect(report.errors).toEqual([])
    expect(where(report.warnings)).toContain('pages/home.json slides.0.project')
    expect(where(report.warnings)).toContain('awards.json awards.0.projects.0')
  })

  it('with known photos given, every referenced photo must be known', () => {
    const report = check(
      (files) => {
        at(files, 'projects/fangxia-hotel.json').images = [photo('gone')]
        at(files, 'news/ies-2023.json').cover = photo('gone')
        firstAward(files).image = photo('gone')
        firstOffice(files).photo = photo('gone')
        const home = at(files, 'pages/home.json')
        home.slides = [{ image: photo('gone') }]
        ;(home.designer as Record<string, unknown>).photo = photo('gone')
        ;(at(files, 'pages/contact.json').careers as Record<string, unknown>).photo = photo('gone')
      },
      new Set(['a1b2c3']),
    )
    expect(where(report.errors)).toEqual([
      'offices.json 0.photo',
      'awards.json awards.0.image',
      'projects/fangxia-hotel.json images.0',
      'news/ies-2023.json cover',
      'pages/home.json slides.0.image',
      'pages/home.json designer.photo',
      'pages/contact.json careers.photo',
    ])
  })

  it('with photos skipped, photos are not checked', () => {
    const report = check((files) => {
      at(files, 'projects/fangxia-hotel.json').images = [photo('gone')]
    })
    expect(report.errors).toEqual([])
  })
})

describe('T002-6 images', () => {
  const withImage = (image: Record<string, unknown>) =>
    check((files) => {
      at(files, 'projects/fangxia-hotel.json').cover = { ...photo('a1b2c3', 800, 600), ...image }
    })
  const crop = (x: number, y: number, width: number, height: number) => ({
    crop: { x, y, width, height },
  })

  it.each([
    ['past the right edge', crop(100, 0, 701, 600)],
    ['past the bottom edge', crop(0, 1, 800, 600)],
    ['negative x', crop(-1, 0, 100, 100)],
    ['zero width', crop(0, 0, 0, 100)],
    ['negative height', crop(0, 0, 100, -5)],
    ['fractional pixels', crop(0.5, 0, 100, 100)],
    ['rotated 90, fitting only unrotated', { rotate: 90, ...crop(0, 0, 800, 600) }],
    ['rotated 45', { rotate: 45 }],
    ['focus above 1', { focus: { x: 1.2, y: 0.5 } }],
    ['focus below 0', { focus: { x: 0.5, y: -0.1 } }],
    ['id with a slash', { id: 'a/b' }],
    ['id with dots', { id: '..' }],
    ['zero width', { width: 0 }],
    ['fractional height', { height: 10.5 }],
  ])('%s fails', (_, image) => {
    expect(where(withImage(image).errors)[0]).toMatch(/^projects\/fangxia-hotel.json cover/)
  })

  it.each([
    ['the whole image', crop(0, 0, 800, 600)],
    ['rotated 90, fitting the swapped sides', { rotate: 90, ...crop(0, 0, 600, 800) }],
    ['rotated 180, same sides', { rotate: 180, ...crop(0, 0, 800, 600) }],
    ['focus at the edges', { focus: { x: 0, y: 1 } }],
  ])('%s passes', (_, image) => {
    expect(withImage(image).errors).toEqual([])
  })

  it('names the full path of a nested error', () => {
    const report = check((files) => {
      at(files, 'projects/fangxia-hotel.json').images = [
        photo(),
        photo(),
        { ...photo(), ...crop(0, 0, 9999, 1) },
      ]
    })
    expect(where(report.errors)).toEqual(['projects/fangxia-hotel.json images.2.crop'])
  })
})

describe('T002-7 text stays text', () => {
  it('keeps a script tag as plain text', () => {
    const script = '<script>alert(1)</script>'
    const report = check((files) => {
      at(files, 'news/ies-2023.json').body = [
        { type: 'paragraph', text: { en: script, cn: script } },
      ]
      at(files, 'projects/fangxia-hotel.json').title = { en: script, cn: script }
    })
    expect(report.errors).toEqual([])
  })

  it('an unknown body block type fails', () => {
    const report = check((files) => {
      at(files, 'news/ies-2023.json').body = [{ type: 'html', html: '<b>x</b>' }]
    })
    expect(where(report.errors)).toEqual(['news/ies-2023.json body.0.type'])
  })
})

describe('T002-8 every message in both languages', () => {
  const broken: [string, (files: Files) => void][] = [
    ['missing file', (f) => delete f['pages/site.json']],
    ['unknown file', (f) => (f['projects/notes.txt'] = 'x')],
    ['nested folder', (f) => (f['projects/a/b.json'] = project('b'))],
    ['wrong type', (f) => (at(f, 'projects/fangxia-hotel.json').hidden = 'yes')],
    ['bad date', (f) => (at(f, 'news/ies-2023.json').date = '2023-02-29')],
    ['bad email', (f) => (firstOffice(f).email = 'info')],
    ['bad map', (f) => (firstOffice(f).map = 'baidu')],
    ['bad result', (f) => (firstAward(f).result = 'nominated')],
    ['too many', (f) => (at(f, 'projects/fangxia-hotel.json').year = 3000)],
    ['not a list', (f) => (f['categories.json'] = {})],
  ]

  it.each(broken)('%s gives a bilingual error naming a file', (_, change) => {
    const report = check(change)
    expect(report.errors.length).toBeGreaterThan(0)
    for (const problem of [...report.errors, ...report.warnings]) {
      expect(problem.file).not.toBe('')
      expect(problem.message.en.trim()).not.toBe('')
      expect(problem.message.cn.trim()).not.toBe('')
      expect(problem.message.cn).toMatch(/[一-鿿]/)
    }
  })

  it('invalid JSON names the file', () => {
    const files = asText(validFiles())
    files['pages/site.json'] = '{ "tabTitle": '
    expect(where(validateContent(files, { photos: 'skip' }).errors)).toEqual(['pages/site.json '])
  })

  it('a leap day in a leap year passes', () => {
    const report = check((files) => {
      at(files, 'news/ies-2023.json').date = '2024-02-29'
    })
    expect(report.errors).toEqual([])
  })
})

describe('hostile input (adversarial review)', () => {
  const site = (text: string) => {
    const files = asText(validFiles())
    files['pages/site.json'] = text
    return validateContent(files, { photos: 'skip' })
  }

  it('deep nesting gives an error instead of throwing', () => {
    const report = site('['.repeat(3000) + ']'.repeat(3000))
    expect(where(report.errors)).toEqual(['pages/site.json '])
  })

  it('nesting a little past the limit inside a known field fails', () => {
    const deep = '{"a":'.repeat(70) + '1' + '}'.repeat(70)
    const report = site(`{"tabTitle":${deep},"footer":{"en":"x","cn":"x"}}`)
    expect(where(report.errors)).toEqual(['pages/site.json '])
  })

  it.each([
    [
      'a very long title',
      (f: Files) =>
        (at(f, 'projects/fangxia-hotel.json').title = { en: 'x'.repeat(301), cn: '酒店' }),
    ],
    [
      'a very long description',
      (f: Files) =>
        (at(f, 'projects/fangxia-hotel.json').description = { en: 'x'.repeat(20_001), cn: '酒店' }),
    ],
    [
      'a very long photo id',
      (f: Files) => (at(f, 'projects/fangxia-hotel.json').cover = photo('a'.repeat(101))),
    ],
    [
      'a very long slug',
      (f: Files) =>
        (at(f, 'awards.json').bodies = [
          { id: 'a'.repeat(101), name: { en: 'x', cn: '奖' }, international: true },
        ]),
    ],
    [
      'a huge photo',
      (f: Files) =>
        (at(f, 'projects/fangxia-hotel.json').cover = photo('a1b2c3', 2 ** 53 - 1, 100)),
    ],
    [
      'too many photos',
      (f: Files) =>
        (at(f, 'projects/fangxia-hotel.json').images = Array.from({ length: 201 }, () => photo())),
    ],
    ['a very long phone', (f: Files) => (firstOffice(f).phone = '1'.repeat(51))],
  ])('%s fails', (_, change) => {
    expect(check(change).errors.length).toBeGreaterThan(0)
  })

  it('the longest allowed description passes', () => {
    const report = check((files) => {
      at(files, 'projects/fangxia-hotel.json').description = { en: 'x'.repeat(20_000), cn: '酒店' }
    })
    expect(report.errors).toEqual([])
  })

  it('a file over the size limit fails without being read', () => {
    const report = site(
      `{"tabTitle":{"en":"${'x'.repeat(300_000)}","cn":"x"},"footer":{"en":"x","cn":"x"}}`,
    )
    expect(where(report.errors)).toEqual(['pages/site.json '])
  })

  it('too many files fail', () => {
    const files = asText(validFiles())
    for (let i = 0; i < 2001; i++) files[`news/n-${String(i)}.json`] = '{}'
    const report = validateContent(files, { photos: 'skip' })
    expect(where(report.errors)).toEqual(['* '])
  })

  it('stops listing errors after 200, and says so', () => {
    const keys = Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`k${String(i)}`, 0]))
    const started = performance.now()
    const report = site(
      JSON.stringify({ ...keys, tabTitle: { en: 'x', cn: 'x' }, footer: { en: 'x', cn: 'x' } }),
    )
    expect(performance.now() - started).toBeLessThan(2000)
    expect(report.errors).toHaveLength(201)
    expect(report.errors.at(-1)?.file).toBe('*')
  })

  it.each([
    '\u3164',
    '\u2800',
    '\u00ad',
    '\u200e',
    '\u034f',
    '\u115f',
    '\u180e',
    '\u2062',
    ' \u200b\ufeff',
  ])('text made only of invisible %s is missing', (invisible) => {
    const report = check((files) => {
      at(files, 'projects/fangxia-hotel.json').title = { en: 'Hotel', cn: invisible }
    })
    expect(where(report.errors)).toEqual(['projects/fangxia-hotel.json title.cn'])
  })

  it.each([
    ['a bidi override', 'Hotel \u202e'],
    ['a bidi isolate', '\u2066Hotel\u2069'],
    ['a control character', 'Ho\u0007tel'],
    ['a newline in a title', 'Fangxia\nHotel'],
    ['a tab', 'Fangxia\tHotel'],
  ])('%s anywhere in text fails', (_, value) => {
    const report = check((files) => {
      at(files, 'projects/fangxia-hotel.json').title = { en: value, cn: '酒店' }
    })
    expect(where(report.errors)).toEqual(['projects/fangxia-hotel.json title.en'])
  })

  it('a control character in a plain field fails', () => {
    const report = check((files) => {
      firstOffice(files).phone = '+86\u202e21'
    })
    expect(where(report.errors)).toEqual(['offices.json 0.phone'])
  })

  it('newlines are allowed in body text and addresses', () => {
    const report = check((files) => {
      at(files, 'projects/fangxia-hotel.json').description = {
        en: 'One.\n\nTwo.',
        cn: '一。\n\n二。',
      }
      firstOffice(files).address = { en: 'Line 1\nLine 2', cn: '上海\n黄浦区' }
    })
    expect(report.errors).toEqual([])
  })

  it('an award listing the same project twice fails', () => {
    const report = check((files) => {
      firstAward(files).projects = ['fangxia-hotel', 'fangxia-hotel']
    })
    expect(where(report.errors)).toEqual(['awards.json awards.0.projects.1'])
  })
})

describe('wrong type versus missing (review B)', () => {
  const message = (change: (files: Files) => void) => check(change).errors[0]?.message

  it.each([
    [
      'year as text',
      (f: Files) => (at(f, 'projects/fangxia-hotel.json').year = '2020'),
      'Expected a number',
      '应为数字',
    ],
    [
      'hidden as text',
      (f: Files) => (at(f, 'projects/fangxia-hotel.json').hidden = 'yes'),
      'Expected true or false',
      '应为是或否',
    ],
    [
      'a fractional crop',
      (f: Files) =>
        (at(f, 'projects/fangxia-hotel.json').cover = {
          ...photo(),
          crop: { x: 0.5, y: 0, width: 10, height: 10 },
        }),
      'Expected a whole number',
      '应为整数',
    ],
    [
      'title as a list',
      (f: Files) => (at(f, 'projects/fangxia-hotel.json').title = []),
      'Expected an object',
      '应为对象',
    ],
    [
      'a missing title',
      (f: Files) => delete at(f, 'projects/fangxia-hotel.json').title,
      'Required',
      '必填',
    ],
    [
      'a title of null',
      (f: Files) => (at(f, 'projects/fangxia-hotel.json').title = null),
      'Expected an object',
      '应为对象',
    ],
  ])('%s says so', (_, change, en, cn) => {
    expect(message(change)).toEqual({ en, cn })
  })
})

describe('machine-translated fields are real text fields', () => {
  it.each(['title.en', 'description.cn'])('%s passes', (path) => {
    const report = check((files) => {
      at(files, 'projects/fangxia-hotel.json').machineTranslated = [path]
    })
    expect(report.errors).toEqual([])
  })

  it.each(['titel.en', 'title', 'year', 'images.0.id', 'title.fr', 'cover.width'])(
    '%s fails',
    (path) => {
      const report = check((files) => {
        at(files, 'projects/fangxia-hotel.json').machineTranslated = [path]
      })
      expect(where(report.errors)).toEqual(['projects/fangxia-hotel.json machineTranslated.0'])
    },
  )

  it('works for news body paragraphs', () => {
    const ok = check((files) => {
      at(files, 'news/ies-2023.json').machineTranslated = ['body.0.text.en']
    })
    const bad = check((files) => {
      at(files, 'news/ies-2023.json').machineTranslated = ['body.1.text.en']
    })
    expect(ok.errors).toEqual([])
    expect(where(bad.errors)).toEqual(['news/ies-2023.json machineTranslated.0'])
  })
})

describe('final review fixes', () => {
  it.each(['title..en', 'title en', 'titel.en'])(
    'machine-translated %j says it is not a text field',
    (path) => {
      const report = check((files) => {
        at(files, 'projects/fangxia-hotel.json').machineTranslated = [path]
      })
      expect(report.errors.map((p) => p.message)).toEqual([
        { en: 'Not a text field', cn: '不是文本字段' },
      ])
    },
  )

  it('measures the file limit in bytes, not characters', () => {
    const files = asText(validFiles())
    const chinese = '灯'.repeat(90_000)
    files['pages/site.json'] =
      `{"tabTitle":{"en":"x","cn":"${chinese}"},"footer":{"en":"x","cn":"x"}}`
    const report = validateContent(files, { photos: 'skip' })
    expect(report.errors.map((p) => `${p.file} ${p.field} ${p.message.en}`)).toEqual([
      'pages/site.json  This file is too large',
    ])
  })
})

describe('last low-severity fixes', () => {
  it.each(['', '\u{F0000}', '͸'])(
    'text made only of private or unassigned %j is missing',
    (blank) => {
      const report = check((files) => {
        at(files, 'projects/fangxia-hotel.json').title = { en: 'Hotel', cn: blank }
      })
      expect(where(report.errors)).toEqual(['projects/fangxia-hotel.json title.cn'])
    },
  )

  it.each([
    ['a lone surrogate', 'Hotel \ud800'],
    ['a lone low surrogate', '\udc00Hotel'],
    ['the noncharacter U+FFFF', 'Hotel ￿'],
    ['the noncharacter U+FDD0', 'Hotel ﷐'],
    ['the noncharacter U+1FFFE', 'Hotel \u{1fffe}'],
  ])('%s fails', (_, value) => {
    const report = check((files) => {
      at(files, 'projects/fangxia-hotel.json').title = { en: value, cn: '酒店' }
    })
    expect(where(report.errors)).toEqual(['projects/fangxia-hotel.json title.en'])
  })

  it('accepts characters outside the basic plane', () => {
    const report = check((files) => {
      at(files, 'projects/fangxia-hotel.json').title = { en: 'Hotel 𝐀', cn: '𠀀酒店' }
    })
    expect(report.errors).toEqual([])
  })

  it('cuts long file names and fields in errors to 200 characters', () => {
    const files = asText(validFiles())
    files[`${'x'.repeat(5000)}.json`] = '{}'
    const keys = JSON.stringify({
      ...JSON.parse(files['pages/site.json'] ?? '{}'),
      ['k'.repeat(5000)]: 1,
    })
    files['pages/site.json'] = keys
    const { errors } = validateContent(files, { photos: 'skip' })
    expect(errors).toHaveLength(2)
    for (const { file, field } of errors) {
      expect(file.length).toBeLessThanOrEqual(200)
      expect(field.length).toBeLessThanOrEqual(200)
    }
  })

  it('counts file names in the total size', () => {
    const files = asText(validFiles())
    for (let i = 0; i < 1000; i++) files[`news/${String(i)}-${'a'.repeat(20_000)}.json`] = '{}'
    const { errors } = validateContent(files, { photos: 'skip' })
    expect(errors.map((p) => p.message.en)).toEqual(['Too many files, or too much content'])
  })
})
