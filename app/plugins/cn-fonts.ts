import faces from '#cn-fonts/faces.css?inline'
import { fontLoads, type TextRun } from '~/composables/cnFonts'

type Connection = Navigator & { connection?: { saveData?: boolean } }

function textRuns(nodes: Iterable<Node>): TextRun[] {
  const runs: TextRun[] = []
  for (const start of nodes) {
    const walker = document.createTreeWalker(start, NodeFilter.SHOW_TEXT)
    for (let node: Node | null = start; node; node = walker.nextNode()) {
      const text = node.nodeType === Node.TEXT_NODE ? node.textContent?.trim() : ''
      if (!text || !node.parentElement) continue
      const { fontFamily, fontWeight } = getComputedStyle(node.parentElement)
      runs.push({ text, family: fontFamily, weight: fontWeight })
    }
  }
  return runs
}

export default defineNuxtPlugin((nuxtApp) => {
  const available = import.meta.client ? (document.fonts as FontFaceSet | undefined) : undefined
  if (!available) return
  const fonts: FontFaceSet = available
  const root = document.documentElement
  const chinese = () => nuxtApp.$i18n.locale.value === 'cn'
  const covered = (nodes: Iterable<Node>) =>
    fontLoads(textRuns(nodes)).every(({ font, text }) => fonts.check(font, text))
  let loaded = document.readyState === 'complete'
  let added = false
  let everything: 'waiting' | 'loading' | 'loaded' = 'waiting'
  let pending = 0

  function loadEverything() {
    if (everything !== 'waiting' || (navigator as Connection).connection?.saveData) return
    everything = 'loading'
    const noto = [...fonts.values()].filter((face) => face.family.includes('Noto'))
    void Promise.allSettled(noto.map((face) => face.load())).then((results) => {
      if (results.some(({ status }) => status === 'rejected')) {
        everything = 'waiting'
        return
      }
      everything = 'loaded'
      watcher.disconnect()
      schedule()
    })
  }

  async function settle() {
    if (!loaded || !chinese()) return
    if (!added) {
      added = true
      const style = document.createElement('style')
      style.textContent = faces
      document.head.append(style)
      schedule()
      return
    }
    if (covered([document.body])) {
      root.classList.add('cn-fonts')
      loadEverything()
      return
    }
    root.classList.remove('cn-fonts')
    const needed = fontLoads(textRuns([document.body]))
    const results = await Promise.allSettled(needed.map(({ font, text }) => fonts.load(font, text)))
    if (results.every(({ status }) => status === 'fulfilled')) schedule()
  }

  function schedule() {
    cancelAnimationFrame(pending)
    pending = requestAnimationFrame(() => {
      void settle()
    })
  }

  const watcher = new MutationObserver((changes) => {
    if (!root.classList.contains('cn-fonts')) {
      schedule()
      return
    }
    const arrived = changes.flatMap((change) =>
      change.type === 'characterData' ? [change.target] : [...change.addedNodes],
    )
    if (!covered(arrived)) {
      root.classList.remove('cn-fonts')
      schedule()
    }
  })

  function start() {
    loaded = true
    watcher.observe(document.body, { childList: true, subtree: true, characterData: true })
    schedule()
  }

  watch(
    () => nuxtApp.$i18n.locale.value,
    () => {
      schedule()
    },
  )
  if (loaded) start()
  else window.addEventListener('load', start, { once: true })
})
