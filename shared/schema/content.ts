import { z } from 'zod'

const ZERO_WIDTH = /[\u200b-\u200d\u2060\ufeff]/g

const words = z
  .string()
  .trim()
  .refine((value) => value.replace(ZERO_WIDTH, '').trim() !== '', { error: 'required' })
const text = z.strictObject({ en: words, cn: words })
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { error: 'slug' })
const year = z.number().int().min(1990).max(2100)
const unit = z.number().min(0).max(1)
const pixel = z.number().int()

export const image = z
  .strictObject({
    id: z.string().regex(/^[A-Za-z0-9_-]+$/, { error: 'photo-id' }),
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
  description: text.optional(),
  cover: image,
  images: z.array(image).min(1),
  hidden: z.boolean().default(false),
  machineTranslated: z.array(z.string()).default([]),
})

export const news = z.strictObject({
  slug,
  date: z.iso.date(),
  title: text,
  body: z.array(
    z.discriminatedUnion('type', [
      z.strictObject({ type: z.literal('paragraph'), text }),
      z.strictObject({ type: z.literal('image'), image }),
    ]),
  ),
  cover: image.optional(),
  hidden: z.boolean().default(false),
  machineTranslated: z.array(z.string()).default([]),
})

const awardBody = z.strictObject({ id: slug, name: text, international: z.boolean() })

const award = z.strictObject({
  id: slug,
  year,
  name: text,
  body: slug,
  result: z.enum(['won', 'shortlisted']),
  projects: z.array(slug).default([]),
  image: image.optional(),
})

export const awards = z.strictObject({ bodies: z.array(awardBody), awards: z.array(award) })

export const categories = z.array(z.strictObject({ id: slug, name: text }))

export const offices = z.array(
  z.strictObject({
    id: slug,
    name: text,
    address: text,
    map: z.enum(['google', 'amap']),
    phone: z.string(),
    email: z.email(),
    photo: image.optional(),
  }),
)

export const order = z.record(
  z.string().regex(/^(none|\d{4})$/, { error: 'order-key' }),
  z.array(slug),
)

export const home = z.strictObject({
  slides: z.array(z.strictObject({ image, project: slug.optional() })).min(1),
  about: z.array(text),
  values: z.array(z.strictObject({ title: text, body: text })),
  figures: z.array(z.strictObject({ value: z.string(), label: text })),
  designer: z.strictObject({ name: text, bio: text, photo: image.optional() }),
})

export const contact = z.strictObject({
  heading: text,
  careers: z.strictObject({ body: text, photo: image.optional() }),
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
