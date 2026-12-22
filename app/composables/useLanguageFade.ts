const LEAVE = 160
const SETTLE = 60
const RETURN = 320

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function useLanguageFade() {
  const router = useRouter()
  return async (to: string) => {
    const root = document.documentElement
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await router.push(to)
      return
    }
    root.dataset.relang = 'out'
    await wait(LEAVE)
    await router.push(to)
    await nextTick()
    await wait(SETTLE)
    root.dataset.relang = 'in'
    await wait(RETURN)
    delete root.dataset.relang
  }
}
