import { z } from 'zod'

const INVISIBLE = /[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zs}\p{M}\u3164\u115f\u1160\uffa0\u2800\s]/gu
const NEWLINE = 0x0a

function hidden(code: number, lines: boolean) {
  if (code === NEWLINE) return !lines
  return (
    code < 0x20 ||
    (code >= 0x7f && code <= 0x9f) ||
    (code >= 0x202a && code <= 0x202e) ||
    (code >= 0x2066 && code <= 0x2069) ||
    (code >= 0xd800 && code <= 0xdfff) ||
    (code >= 0xfdd0 && code <= 0xfdef) ||
    (code & 0xfffe) === 0xfffe
  )
}

function plain(max: number, lines = false) {
  return z
    .string()
    .max(max)
    .refine((value) => ![...value].some((char) => hidden(char.codePointAt(0) ?? 0, lines)), {
      error: 'bad-character',
    })
}

function words(max: number, lines = false) {
  return plain(max, lines)
    .trim()
    .refine((value) => value.replace(INVISIBLE, '') !== '', { error: 'required' })
}

const bilingual = (rules: z.ZodType<string>) => z.strictObject({ en: rules, cn: rules })
const text = bilingual(words(300))
const address = bilingual(words(500, true))
const prose = bilingual(words(20_000, true))

const slug = z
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

const year = z.number().int().min(1990).max(2100)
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
  description: prose.optional(),
  cover: image,
  images: list(image, 200).min(1),
  hidden: z.boolean().default(false),
  machineTranslated: fieldPaths,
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
})

const awardBody = z.strictObject({ id: slug, name: text, international: z.boolean() })

const award = z.strictObject({
  id: slug,
  year,
  name: text,
  body: slug,
  result: z.enum(['won', 'shortlisted']),
  projects: unique(slug, 50).default([]),
  image: image.optional(),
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
  values: list(z.strictObject({ title: text, body: prose }), 50),
  figures: list(z.strictObject({ value: plain(50), label: text }), 50),
  designer: z.strictObject({ name: text, bio: prose, photo: image.optional() }),
})

export const contact = z.strictObject({
  heading: text,
  careers: z.strictObject({ body: prose, photo: image.optional() }),
})

export const site = z.strictObject({ tabTitle: text, footer: text })

export type Text = z.infer<typeof text>
export type Image = z.infer<typeof image>
export type Project = z.infer<typeof project>
export type News = z.infer<typeof news>
export type Awards = z.infer<typeof awards>
export type Categories = z.infer<typeof categories>
export type Offices = z.infer<typeof offices>
export type Order = z.infer<typeof order>
export type Home = z.infer<typeof home>
export type Contact = z.infer<typeof contact>
export type Site = z.infer<typeof site>
