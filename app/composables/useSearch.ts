import { searchView, type SearchIndex, type SearchView } from './search'

export type IndexStatus = 'loading' | 'ready' | 'failed'

const EMPTY: SearchView = { groups: [], note: undefined, count: undefined, browse: [] }

const inSearchEntry = () => (history.state as { search?: boolean } | null)?.search === true

export function useSearch() {
  const { t, locale } = useI18n()
  const localePath = useLocalePath()
  const route = useRoute()
  const router = useRouter()
  const open = ref(false)
  const query = ref('')
  const status = ref<IndexStatus>('loading')
  const index = shallowRef<SearchIndex>()

  async function load() {
    if (index.value?.locale === locale.value) {
      status.value = 'ready'
      return
    }
    status.value = 'loading'
    try {
      index.value = await $fetch<SearchIndex>(`/search/${locale.value}.json`)
      status.value = 'ready'
    } catch {
      status.value = 'failed'
    }
  }

  watch(open, (now) => {
    if (now) void load()
    else query.value = ''
  })
  let dropped: (() => void) | undefined
  function dropEntry() {
    router.listening = false
    return new Promise<void>((resolve) => {
      dropped = resolve
      history.back()
    })
  }
  function onPop(event: PopStateEvent) {
    if (!dropped) {
      open.value = inSearchEntry()
      return
    }
    event.stopImmediatePropagation()
    router.listening = true
    dropped()
    dropped = undefined
  }

  function show() {
    if (open.value) return
    history.pushState({ ...history.state, search: true }, '')
    open.value = true
  }
  function hide() {
    if (inSearchEntry()) void dropEntry()
    open.value = false
  }
  onMounted(() => {
    open.value = inSearchEntry()
    window.addEventListener('popstate', onPop)
  })
  const stopGuard = router.beforeEach(async (to, from) => {
    if (import.meta.client && to.fullPath !== from.fullPath && inSearchEntry()) await dropEntry()
  })
  onBeforeUnmount(() => {
    window.removeEventListener('popstate', onPop)
    stopGuard()
  })
  watch(
    () => route.fullPath,
    () => (open.value = false),
  )

  function choose(to: string) {
    if (to === route.fullPath) hide()
  }

  const view = computed(() =>
    index.value && status.value === 'ready'
      ? searchView(index.value, query.value, {
          say: (key, values) =>
            typeof values.n === 'number' ? t(key, values, values.n) : t(key, values),
          link: (target) => localePath(target),
        })
      : EMPTY,
  )

  return {
    open,
    show,
    hide,
    choose,
    query,
    status,
    groups: computed(() => view.value.groups),
    note: computed(() => view.value.note),
    count: computed(() => view.value.count),
    browse: computed(() => view.value.browse),
  }
}
