import { searchView, type SearchIndex, type SearchView } from './search'

export type IndexStatus = 'loading' | 'ready' | 'failed'

const EMPTY: SearchView = { groups: [], note: undefined, count: undefined, browse: [] }

export function useSearch() {
  const { t, locale } = useI18n()
  const localePath = useLocalePath()
  const route = useRoute()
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
  watch(
    () => route.fullPath,
    () => (open.value = false),
  )

  function choose(to: string) {
    if (to === route.fullPath) open.value = false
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
    choose,
    query,
    status,
    groups: computed(() => view.value.groups),
    note: computed(() => view.value.note),
    count: computed(() => view.value.count),
    browse: computed(() => view.value.browse),
  }
}
