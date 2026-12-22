import type { Locator, Page } from '@playwright/test'

export const viewportWidth = (page: Page) => page.viewportSize()?.width ?? 0

export async function box(locator: Locator) {
  const found = await locator.boundingBox()
  if (!found) throw new Error('Not shown on the page')
  return found
}

export async function overflowing(page: Page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth
    const found: string[] = []
    if (document.documentElement.scrollWidth > window.innerWidth)
      found.push('page scrolls sideways')
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      if (el.closest('dialog:not([open]), .skip') || !el.offsetParent) continue
      const r = el.getBoundingClientRect()
      const clipped =
        el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible'
      if (r.width > 1 && (r.right > width + 1 || r.left < -1 || clipped))
        found.push(`${el.tagName.toLowerCase()}.${el.className}: ${el.textContent.slice(0, 30)}`)
    }
    return found
  })
}
