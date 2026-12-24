import { z } from 'zod'

const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u
const CONTROL = /[\p{Cc}\uFFFD]/u
const ENTITY = /&[a-z]+;/i

function plain(max: number, lines = false) {
  return z
    .string()
    .max(max)
    .refine((value) => !CONTROL.test(lines ? value.replaceAll('\n', '') : value), {
      error: 'bad-character',
    })
    .refine((value) => !ENTITY.test(value), { error: 'html-entity' })
}

function words(max: number, lines = false) {
  return plain(max, lines).refine((value) => VISIBLE.test(value), { error: 'required' })
}

const bilingual = (rules: z.ZodType<string>) => z.strictObject({ en: rules, cn: rules })
const text = bilingual(words(300))
const address = bilingual(words(500, true))
const prose = bilingual(words(20_000, true))
const override = (rules: z.ZodType<string>) =>
  z.strictObject({ en: rules.optional(), cn: rules.optional() })

export const slug = z
  .string()
  .max(100)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { error: 'slug' })

function list<T extends z.ZodType>(item: T, max: number) {
  return z.array(item).max(max)
}

function unique<T extends z.ZodType<string>>(item: T, max: number) {
  return list(item, max).superRefine((items, context) => {
    items.forEach((value, index) => {
      if (items.indexOf(value) !== index) {
        context.addIssue({ code: 'custom', message: 'listed-twice', path: [index] })
      }
    })
  })
}

const fieldPaths = unique(
  z
    .string()
    .max(200)
    .regex(/^[A-Za-z0-9]+(\.[A-Za-z0-9]+)*$/, { error: 'text-field' }),
  200,
).default([])

export const SOURCES = ['en-site', 'cn-site', 'drive'] as const
const sources = unique(z.enum(SOURCES), SOURCES.length).default([])

export const year = z.number().int().min(1990).max(2100)
const unit = z.number().min(0).max(1)
const pixel = z.number().int().max(20_000)

export const image = z
  .strictObject({
    id: z
      .string()
      .max(100)
      .regex(/^[A-Za-z0-9_-]+$/, { error: 'photo-id' }),
    width: pixel.positive(),
    height: pixel.positive(),
    rotate: z.literal([90, 180, 270]).optional(),
    crop: z
      .strictObject({
        x: pixel.min(0),
        y: pixel.min(0),
        width: pixel.positive(),
        height: pixel.positive(),
      })
      .optional(),
    focus: z.strictObject({ x: unit, y: unit }).optional(),
  })
  .refine(
    ({ crop, ...photo }) => {
      if (!crop) return true
      const { width, height } = rotatedSize(photo)
      return crop.x + crop.width <= width && crop.y + crop.height <= height
    },
    { error: 'crop-outside', path: ['crop'] },
  )

interface Size {
  width: number
  height: number
  rotate?: 90 | 180 | 270
}

export function rotatedSize({ width, height, rotate }: Size): Size {
  return rotate === 90 || rotate === 270 ? { width: height, height: width } : { width, height }
}

export const project = z.strictObject({
  slug,
  category: slug,
  year: year.optional(),
  title: text,
  location: text,
  address: address.optional(),
  description: prose.optional(),
  cover: image,
  images: list(image, 200).min(1),
  rendering: z.boolean().optional(),
  hidden: z.boolean().default(false),
  machineTranslated: fieldPaths,
  source: sources,
})

export const news = z.strictObject({
  slug,
  date: z.iso.date(),
  title: text,
  body: list(
    z.discriminatedUnion('type', [
      z.strictObject({ type: z.literal('paragraph'), text: prose }),
      z.strictObject({ type: z.literal('image'), image }),
    ]),
    500,
  ),
  cover: image.optional(),
  hidden: z.boolean().default(false),
  machineTranslated: fieldPaths,
  source: sources,
})

const awardBody = z.strictObject({ id: slug, name: text, international: z.boolean() })

const award = z.strictObject({
  id: slug,
  year,
  name: text,
  displayTitle: override(words(300)).optional(),
  citation: override(words(2000, true)).optional(),
  body: slug,
  result: z.enum(['won', 'shortlisted']),
  projects: unique(slug, 50).default([]),
  image: image.optional(),
  displayImage: z.strictObject({ en: image.optional(), cn: image.optional() }).optional(),
  source: sources,
})

export const awards = z.strictObject({ bodies: list(awardBody, 200), awards: list(award, 2000) })

export const categories = list(z.strictObject({ id: slug, name: text }), 100)

export const offices = list(
  z.strictObject({
    id: slug,
    name: text,
    address,
    map: z.enum(['google', 'amap']),
    phone: plain(50),
    email: z.email().max(254),
    photo: image.optional(),
  }),
  50,
)

export const order = z
  .record(z.string().regex(/^(none|\d{4})$/, { error: 'order-key' }), list(slug, 2000))
  .refine((value) => Object.keys(value).length <= 200, { error: 'too-many' })

export const home = z.strictObject({
  slides: list(z.strictObject({ image, project: slug.optional() }), 50).min(1),
  about: list(prose, 50),
  photo: image.optional(),
  values: list(z.strictObject({ title: text, body: prose }), 50),
  figures: list(z.strictObject({ value: plain(50), label: text }), 50),
  designer: z.strictObject({
    name: text,
    role: text.optional(),
    bio: z.strictObject({
      en: list(words(2000), 50).min(1, { error: 'required' }),
      cn: list(words(2000), 50).min(1, { error: 'required' }),
    }),
    positions: z
      .strictObject({
        cn: list(z.strictObject({ organisation: words(300), title: words(300) }), 50),
      })
      .optional(),
    photo: image.optional(),
    caption: text.optional(),
  }),
})

export const contact = z.strictObject({
  heading: text,
  careers: z.strictObject({
    body: prose,
    email: z.email().max(254).optional(),
    phone: plain(50).optional(),
    photo: image.optional(),
  }),
})

export const site = z.strictObject({ tabTitle: text, footer: text })

export type Text = z.infer<typeof text>
export type Image = z.infer<typeof image>
export type Project = z.infer<typeof project>
export type News = z.infer<typeof news>
export type Order = z.infer<typeof order>
export type Awards = z.infer<typeof awards>
export type Categories = z.infer<typeof categories>
export type Offices = z.infer<typeof offices>
export type Home = z.infer<typeof home>
export type Contact = z.infer<typeof contact>
export type Site = z.infer<typeof site>
