import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ValuesArt from './ValuesArt.vue'

describe('ValuesArt', () => {
  it('is one image for screen readers, with nothing to tab to', async () => {
    const wrapper = await mountSuspended(ValuesArt)

    expect(wrapper.attributes('role')).toBe('img')
    expect(wrapper.attributes('aria-label')).toBe('Art, Technology, Lighting')
    expect(wrapper.findAll('button, [tabindex], a')).toHaveLength(0)
  })
})
