import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { defineComponent, h, nextTick } from 'vue'
import { useSearch } from './useSearch'
import type { SearchIndex } from './search'

const index: SearchIndex = {
  locale: 'en',
  categories: [{ id: 'hospitality', name: 'Hospitality', count: 1 }],
  projects: [
    {
      slug: 'fangxia-hotel',
      title: 'Fangxia Hotel',
      other: '放下酒店',
      place: 'Wuxi, China',
      otherPlace: '中国无锡',
      line: 'Wuxi, China · 2023 · Hospitality',
      awards: [],
      text: '',
      cover: { id: 'p', width: 3, height: 2 },
    },
  ],
  news: [],
  awards: [],
}

let wrapper: { unmount: () => void } | undefined

async function mounted() {
  let state: ReturnType<typeof useSearch> | undefined
  wrapper = await mountSuspended(
    defineComponent({
      setup() {
        state = useSearch()
        return () => h('div')
      },
    }),
  )
  if (!state) throw new Error('not set up')
  return state
}

const settle = () =>
  vi.waitFor(async () => {
    await nextTick()
  })

afterEach(() => {
  wrapper?.unmount()
  history.replaceState({}, '')
})

describe('T011-3 the search index', () => {
  it('says so when the index cannot be downloaded', async () => {
    registerEndpoint('/search/en.json', () => {
      throw new Error('offline')
    })
    const search = await mounted()
    search.show()
    await vi.waitFor(() => {
      expect(search.status.value).toBe('failed')
    })
    expect(search.groups.value).toEqual([])
  })

  it('is fetched only once search opens, then answers locally with links in the page language', async () => {
    const served = vi.fn(() => index)
    registerEndpoint('/search/en.json', served)
    const search = await mounted()
    expect(served).not.toHaveBeenCalled()

    search.show()
    await vi.waitFor(() => {
      expect(search.status.value).toBe('ready')
    })
    expect(search.browse.value.map((item) => item.to)).toEqual(['/projects?category=hospitality'])

    search.query.value = 'aquarium'
    await settle()
    expect(search.note.value).toContain('aquarium')

    search.hide()
    await settle()
    search.show()
    await settle()
    expect(search.query.value).toBe('')
    expect(served).toHaveBeenCalledOnce()

    await navigateTo('/projects?category=hospitality')
    await vi.waitFor(() => {
      expect(search.open.value).toBe(false)
    })

    search.show()
    search.choose('/news')
    expect(search.open.value).toBe(true)
    search.choose('/projects?category=hospitality')
    expect(search.open.value).toBe(false)
  })

  it('opens and closes with the browser’s Back and Forward', async () => {
    registerEndpoint('/search/en.json', () => index)
    const search = await mounted()
    const move = (state: object) => {
      history.replaceState(state, '')
      window.dispatchEvent(new PopStateEvent('popstate', { state }))
    }
    search.show()
    move({})
    expect(search.open.value).toBe(false)
    search.hide()
    move({ search: true })
    expect(search.open.value).toBe(true)
  })
})
