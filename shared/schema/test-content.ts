import type { Image } from './content.ts'

export const photo = (id = 'a1b2c3', width = 1600, height = 1200): Image => ({ id, width, height })

const t = (en: string, cn: string) => ({ en, cn })

export function project(slug: string, extra: Record<string, unknown> = {}) {
  return {
    slug,
    category: 'hospitality',
    year: 2020,
    title: t('Fangxia Hotel', '方夏酒店'),
    location: t('Hangzhou, China', '中国杭州'),
    description: t('A hotel.', '一家酒店。'),
    cover: photo(),
    images: [photo()],
    ...extra,
  }
}

export function validFiles(): Record<string, unknown> {
  return {
    'categories.json': [
      { id: 'hospitality', name: t('Hospitality', '酒店餐饮') },
      { id: 'commercial', name: t('Commercial', '商业办公') },
    ],
    'offices.json': [
      {
        id: 'shanghai',
        name: t('Shanghai', '总部'),
        address: t('333 Baotun Road, Shanghai', '上海市黄浦区保屯路333弄18号'),
        map: 'amap',
        phone: '+86 21 5213 7649',
        email: 'info@atl-design.com',
      },
    ],
    'order.json': { '2020': ['fangxia-hotel'], none: ['zh-8'] },
    'awards.json': {
      bodies: [{ id: 'ies', name: t('IES', 'IES 照明大奖'), international: true }],
      awards: [
        {
          id: 'ies-2023-fangxia',
          year: 2023,
          name: t('Award of Merit', '优秀奖'),
          body: 'ies',
          result: 'won',
          projects: ['fangxia-hotel'],
        },
      ],
    },
    'projects/fangxia-hotel.json': project('fangxia-hotel'),
    'projects/zh-8.json': project('zh-8', { year: undefined, category: 'commercial' }),
    'news/ies-2023.json': {
      slug: 'ies-2023',
      date: '2023-09-08',
      title: t('IES awards', 'IES 奖'),
      body: [
        { type: 'paragraph', text: t('We won.', '我们获奖了。') },
        { type: 'image', image: photo() },
      ],
    },
    'pages/home.json': {
      slides: [{ image: photo(), project: 'fangxia-hotel' }],
      about: [t('About us.', '关于我们。')],
      values: [{ title: t('People first', '以人为本'), body: t('Users first.', '使用者优先。') }],
      figures: [{ value: '20+', label: t('Years', '年') }],
      designer: { name: t('Richard Wang', '汪建平'), bio: t('Founder.', '创始人。') },
    },
    'pages/contact.json': {
      heading: t('Contact', '联系我们'),
      careers: { body: t('Write to us.', '欢迎来信。') },
    },
    'pages/site.json': {
      tabTitle: t('ATL Lighting Design', '艾特照明设计'),
      footer: t('© ATL', '© 艾特'),
    },
  }
}

export const asText = (files: Record<string, unknown>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(files)
      .filter(([, value]) => value !== undefined)
      .map(([path, value]) => [path, JSON.stringify(value)]),
  )
