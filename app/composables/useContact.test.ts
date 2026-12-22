import { describe, expect, it } from 'vitest'
import { careersText, mapLink, telLink } from './useContact'

describe('contact links', () => {
  it('T010-3 opens AMap with the Chinese address for China, Google Maps for Calgary', () => {
    const amap = new URL(
      mapLink({
        map: 'amap',
        address: { en: 'Building 18, 333 Baotun Road', cn: '上海市黄浦区\n保屯路333弄18号' },
      }),
    )
    expect(amap.host).toBe('uri.amap.com')
    expect(amap.searchParams.get('keyword')).toBe('上海市黄浦区 保屯路333弄18号')

    const google = new URL(
      mapLink({
        map: 'google',
        address: {
          en: 'Suite 340, 600 Crowfoot Crescent NW\nCalgary, AB, Canada T3G 0B4',
          cn: 'Suite 340, 600 Crowfoot Crescent NW\nCalgary, AB, Canada T3G 0B4',
        },
      }),
    )
    expect(google.host).toBe('www.google.com')
    expect(google.searchParams.get('query')).toBe(
      'Suite 340, 600 Crowfoot Crescent NW, Calgary, AB, Canada T3G 0B4',
    )
  })

  it('T010-3 dials the number without spaces', () => {
    expect(telLink('+86 21 5213 7649')).toBe('tel:+862152137649')
  })
})

describe('Join Us', () => {
  it('shows the careers text only when there is no email or phone to reach', () => {
    expect(careersText({})).toBe(true)
    expect(careersText({ email: 'hr@atl-design.com' })).toBe(false)
    expect(careersText({ phone: '+86 21 5213 7649' })).toBe(false)
  })
})
