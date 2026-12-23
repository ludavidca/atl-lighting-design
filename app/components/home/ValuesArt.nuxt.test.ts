import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ValuesArt from './ValuesArt.vue'

describe('ValuesArt', () => {
  it('holds a tapped tile until Escape or a tap outside the tiles', async () => {
    const wrapper = await mountSuspended(ValuesArt, { attachTo: document.body })
    const tile = wrapper.findAll('.tile')[1]
    const held = () => wrapper.findAll('.tile').map((item) => item.attributes('aria-pressed'))

    await tile?.trigger('click')
    expect(held()).toEqual(['false', 'true', 'false'])

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(held()).toEqual(['false', 'false', 'false'])

    await tile?.trigger('click')
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await nextTick()
    expect(held()).toEqual(['false', 'false', 'false'])
    wrapper.unmount()
  })
})
