import { expect, it } from 'vitest'
import { fontLoads } from './cnFonts'

it('asks each Chinese face for the characters it draws on the page, once each', () => {
  const display = "Marcellus, 'Noto Serif SC', 'ATL Serif SC', serif"
  const text = "Commissioner, 'Noto Sans SC', 'ATL Sans SC', sans-serif"
  expect(
    fontLoads([
      { text: '亳都东巷', family: display, weight: '400' },
      { text: '照明 照明', family: text, weight: '400' },
      { text: '案例', family: text, weight: '500' },
      { text: '设计', family: text, weight: '600' },
    ]),
  ).toEqual([
    { font: '500 1em "Noto Serif SC"', text: '亳都东巷' },
    { font: '400 1em "Noto Sans SC"', text: '照明 ' },
    { font: '500 1em "Noto Sans SC"', text: '案例设计' },
  ])
})
