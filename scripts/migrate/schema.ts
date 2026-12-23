import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { awards, image, slug } from '../../shared/schema/content.ts'

const bilingual = z.strictObject({ en: z.string(), cn: z.string() })

export const sites = z.strictObject({ v1: z.url(), cn: z.url(), wordpress: z.url() })

export const v1File = z.object({
  projects: z.record(
    z.string(),
    z.record(
      z.string(),
      z.object({
        description: z.string(),
        images: z.array(z.string()),
        location: z.string(),
        time: z.number(),
      }),
    ),
  ),
  news: z.record(
    z.string(),
    z.object({ date: z.string(), article: z.string(), images: z.array(z.string()) }),
  ),
  awards: z.record(z.string(), z.object({ awards: z.array(z.string()), image: z.string() })),
})

export const wordpressMedia = z.array(
  z.object({
    id: z.number(),
    title: z.string(),
    url: z.string(),
    width: z.number().nullable(),
    height: z.number().nullable(),
    scaled: z.boolean(),
    thumb: z.string().nullable(),
  }),
)

export const PHOTO_SOURCES = ['drive', 'wordpress', 'cn-site', 'v1'] as const

const photo = z.strictObject({
  url: z.string(),
  source: z.enum(PHOTO_SOURCES),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  fingerprint: z.string().regex(/^[0-9a-f]{16}$/),
  sha256: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
  detail: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
})
export type Photo = z.infer<typeof photo>
export const photos = z.array(photo)

export const failures = z.array(
  z.strictObject({ url: z.string(), kind: z.enum(['gone', 'failed']), reason: z.string() }),
)
export type Failure = z.infer<typeof failures>[number]

const partial = bilingual.partial()

const chosen = z.strictObject({ url: z.string(), reason: z.string() })

const paragraphs = z.strictObject({ en: z.array(z.string()), cn: z.array(z.string()) })

export const prototype = z.strictObject({
  projects: z.array(
    z.strictObject({
      slug: z.string(),
      title: bilingual,
      location: bilingual,
      address: bilingual.optional(),
      year: z.number().optional(),
      category: slug,
      description: paragraphs,
      photos: z.array(z.string()),
      translated: z.array(z.enum(['description.en'])).optional(),
    }),
  ),
  awards: z.array(
    z.strictObject({
      project: z.string().nullable(),
      also: z.array(z.string()).optional(),
      year: z.number(),
      body: z.string(),
      name: partial.extend({ en: z.string() }),
      picture: z.string().optional(),
    }),
  ),
  bodies: z.record(z.string(), z.string()),
  news: z.array(
    z.strictObject({
      slug: z.string(),
      date: z.iso.date(),
      photos: z.array(z.string()),
      title: partial.extend({ en: z.string() }),
      paragraphs: paragraphs.partial().extend({ en: z.array(z.string()) }),
    }),
  ),
  exact: z.array(z.string()),
})
export type Prototype = z.infer<typeof prototype>

export const matches = z.strictObject({
  places: z.partialRecord(z.string(), z.string()),
  trimmed: z.array(z.string()).default([]),
  projects: z.array(
    z.strictObject({
      slug: z.string(),
      category: z.string(),
      v1: z.string().optional(),
      cn: z.number().optional(),
      cnShared: z.number().optional(),
      honors: z.array(z.number()).optional(),
      news: z.array(z.number()).optional(),
      drive: z.array(z.string()).optional(),
      title: partial,
      place: z.string(),
      placeNote: z.string().optional(),
      year: z.number().optional(),
      yearNote: z.string().optional(),
      match: z.string().optional(),
      categoryNote: z.string().optional(),
      drop: z.array(chosen).optional(),
      first: chosen.optional(),
    }),
  ),
  news: z.array(
    z.strictObject({
      slug: z.string(),
      v1: z.string().optional(),
      cn: z.number().optional(),
      title: partial.optional(),
      note: z.string().optional(),
      photo: chosen.optional(),
      focus: z
        .strictObject({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })
        .optional(),
    }),
  ),
  bodies: awards.shape.bodies,
  awards: z.array(
    z.strictObject({
      id: z.string(),
      year: z.number(),
      body: z.string(),
      result: z.enum(['won', 'shortlisted']).optional(),
      name: bilingual,
      projects: z.array(z.string()),
      v1: z.string().optional(),
      v1News: z.string().optional(),
      honor: z.number().optional(),
      drive: z.boolean().optional(),
      note: z.string().optional(),
      photo: chosen.optional(),
      focus: z
        .strictObject({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })
        .optional(),
    }),
  ),
  excluded: z.array(
    z.strictObject({
      kind: z.enum(['project', 'news', 'award']),
      ref: z.string(),
      reason: z.string(),
    }),
  ),
})
export type Matches = z.infer<typeof matches>

const page = z.record(z.string(), z.unknown())

export const pages = z.strictObject({
  slides: z.array(z.string()),
  slideProjects: z.array(z.string()).optional(),
  homePhoto: z.string(),
  designerPhoto: z.string(),
  designerPhotoFocus: image.shape.focus,
  officePhotos: z.record(z.string(), z.string()),
  careersPhoto: z.string().optional(),
  home: z.looseObject({ designer: z.record(z.string(), z.unknown()) }),
  contact: page,
  site: page,
  offices: z.array(z.looseObject({ id: z.string() })),
  categories: z.array(z.unknown()),
  translated: z.array(z.string()),
  check: z.array(z.string()),
})
export type Pages = z.infer<typeof pages>

export const translations = z.record(
  z.string(),
  z.strictObject({ from: z.string().regex(/^[0-9a-f]{16}$/), text: z.string() }),
)
export type Translations = Partial<z.infer<typeof translations>>

export const shrunkPhotos = z.record(
  z.string(),
  z.strictObject({ from: z.number(), to: z.number(), quality: z.number() }),
)
export type Shrunk = z.infer<typeof shrunkPhotos>[string]

export const shots = z.record(
  z.string(),
  z.strictObject({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    grey: z.base64(),
    frame: z.base64(),
    bars: z.boolean(),
    colour: z.tuple([z.number(), z.number(), z.number()]),
  }),
)

export const readJson = <T>(path: string, schema: z.ZodType<T>): T =>
  schema.parse(JSON.parse(readFileSync(path, 'utf8')))
