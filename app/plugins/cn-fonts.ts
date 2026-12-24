import faces from '#cn-fonts/faces.css?inline'
import { fontLoads, type TextRun } from '~/composables/cnFonts'

function textRuns(root: Element): TextRun[] {
  const runs: TextRun[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.trim()
    if (!text || !node.parentElement) continue
    const { fontFamily, fontWeight } = getComputedStyle(node.parentElement)
    runs.push({ text, family: fontFamily, weight: fontWeight })
  }
  return runs
}

async function swapIn() {
  const fonts = document.fonts as FontFaceSet | undefined
  if (!fonts) return
  const style = document.createElement('style')
  style.textContent = faces
  document.head.append(style)
  await Promise.allSettled(
    fontLoads(textRuns(document.body)).map(({ font, text }) => fonts.load(font, text)),
  )
  document.documentElement.classList.add('cn-fonts')
  fonts.forEach((face) => {
    if (face.family.includes('Noto')) void face.load().catch(() => undefined)
  })
}

export default defineNuxtPlugin((nuxtApp) => {
  if (import.meta.server) return
  const loaded = ref(document.readyState === 'complete')
  window.addEventListener(
    'load',
    () => {
      loaded.value = true
    },
    { once: true },
  )
  let started = false
  watchEffect(() => {
    if (started || !loaded.value || nuxtApp.$i18n.locale.value !== 'cn') return
    started = true
    void swapIn()
  })
})
