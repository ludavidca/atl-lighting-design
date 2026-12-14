import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ProjectGrid from './ProjectGrid.vue'

const tiles = Array.from({ length: 8 }, (_, i) => ({
  slug: `p${i}`,
  to: `/projects/p${i}`,
  title: `Project ${i}`,
  place: 'Shanghai',
  cover: { id: 'gallery-hall', width: 3000, height: 2000 },
}))

const priorities = (html: string) =>
  [...html.matchAll(/fetchpriority="(\w+)"/g)].map((match) => match[1])

describe('ProjectGrid', () => {
  it('marks only the tiles now on the first screen as priority', async () => {
    const grid = await mountSuspended(ProjectGrid, { props: { tiles, carried: null } })
    expect(priorities(grid.html())).toEqual([
      'high',
      'high',
      'high',
      'high',
      'high',
      'auto',
      'auto',
      'auto',
    ])
    await grid.setProps({ tiles: tiles.slice(5) })
    expect(priorities(grid.html())).toEqual(['high', 'high', 'high'])
  })
})
