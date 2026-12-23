import type { Offices } from '~~/shared/schema/content'

type Office = Offices[number]

const oneLine = (text: string, separator: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join(separator)

export function mapLink({ map, address }: Pick<Office, 'map' | 'address'>): string {
  if (map === 'amap') {
    const keyword = encodeURIComponent(oneLine(address.cn, ' '))
    return `https://uri.amap.com/search?keyword=${keyword}&callnative=1`
  }
  const query = encodeURIComponent(oneLine(address.en, ', '))
  return `https://www.google.com/maps/search/?api=1&query=${query}`
}

export function telLink(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`
}

export function addressLines(address: string): string[] {
  return address.split('\n').filter((line) => line.trim())
}

export function careersText({ email, phone }: { email?: string; phone?: string }): boolean {
  return !email && !phone
}
