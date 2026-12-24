import type { WordKey } from '../words'

const NAMES: [pattern: RegExp, key: WordKey][] = [
  [/^news\/.*:title/, 'headline'],
  [/^pages\/home\.json:values\.\d+\.title/, 'valueHeading'],
  [/^pages\/home\.json:values\.\d+\.body/, 'valueText'],
  [/^pages\/home\.json:designer\.name/, 'personName'],
  [/^pages\/home\.json:designer\.positions\.\w+\.\d+\.title/, 'positionTitle'],
  [/^pages\/home\.json:designer\.positions\.\w+\.\d+\.organisation/, 'organisation'],
  [/^pages\/contact\.json:careers\.body/, 'careersText'],
  [/^pages\/contact\.json:careers\.email/, 'careersEmail'],
  [/^pages\/contact\.json:careers\.phone/, 'careersPhone'],
  [/^awards\.json:awards\.\d+\.name/, 'prize'],
  [/^awards\.json:awards\.\d+\.displayTitle/, 'awardTitle'],
  [/^awards\.json:awards\.\d+\.citation/, 'prizeLines'],
  [/^awards\.json:bodies\.\d+\.name/, 'bodyName'],
]

const PARTS: Record<string, WordKey> = {
  title: 'fieldName',
  location: 'fieldPlace',
  description: 'fieldDescription',
  images: 'photos',
  cover: 'cover',
  category: 'categoryPickOne',
  name: 'fieldName',
  text: 'paragraph',
  heading: 'pageHeading',
  tabTitle: 'tabTitle',
  footer: 'footer',
  address: 'address',
  email: 'email',
  phone: 'telephone',
  label: 'figureLabel',
  value: 'figure',
  bio: 'biography',
  role: 'role',
  caption: 'caption',
  about: 'paragraph',
}

export function fieldWord(file: string, field: string): WordKey | undefined {
  const known = NAMES.find(([pattern]) => pattern.test(`${file}:${field}`))
  return known?.[1] ?? PARTS[field.split('.').find((part) => part in PARTS) ?? '']
}
