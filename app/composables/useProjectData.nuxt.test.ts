import { describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { defineComponent, h } from 'vue'
import { useCarriedPhoto, useCategoryMemory, useProject, useProjectList } from './useProjectData'

vi.mock('./useSiteContent', async () => {
  const { publicContent } = await import('./usePublicContent')
  return {
    siteContent: publicContent({
      '': import.meta.glob('../../tests/fixtures/content/*.json', { import: 'default' }),
      projects: import.meta.glob('../../tests/fixtures/content/projects/*.json', {
        import: 'default',
      }),
    }),
  }
})

async function within<T>(use: () => Promise<T>): Promise<T> {
  let state: T | undefined
  await mountSuspended(
    defineComponent({
      async setup() {
        state = await use()
        return () => h('div')
      },
    }),
  )
  if (state === undefined) throw new Error('not set up')
  return state
}

describe('project data', () => {
  it('lists visible projects in order and builds a page for each, none for a hidden one', async () => {
    const list = await within(useProjectList)
    const slugs = list.value.projects.map((item) => item.slug)
    expect(slugs[0]).toBe('bodu-east-lane')
    expect(slugs).not.toContain('lakeside-office')
    const page = await within(() => useProject('bodu-east-lane'))
    expect(page.value?.previous?.slug).toBe(slugs.at(-1))
    expect(await within(() => useProject('lakeside-office'))).toHaveProperty('value', null)
  })

  it('remembers the category and the carried photo across the visit', async () => {
    const first = await within(() => Promise.resolve(useCategoryMemory()))
    first.value = 'arts'
    expect((await within(() => Promise.resolve(useCategoryMemory()))).value).toBe('arts')
    expect((await within(() => Promise.resolve(useCarriedPhoto()))).value.slug).toBeNull()
  })
})
