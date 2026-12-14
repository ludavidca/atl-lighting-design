import type { Locator, Page } from '@playwright/test'

export const viewportWidth = (page: Page) => page.viewportSize()?.width ?? 0

export async function box(locator: Locator) {
  const found = await locator.boundingBox()
  if (!found) throw new Error('Not shown on the page')
  return found
}
