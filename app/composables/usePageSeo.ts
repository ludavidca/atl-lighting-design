import type { Image } from '../../shared/schema/content'
import { shareImageUrl, shortDescription } from './seo'
import { siteContent } from './useSiteContent'

interface PageSeo {
  title: string
  description: string
  image?: Image
}

export async function usePageSeo(page: () => PageSeo) {
  const { siteUrl } = useRuntimeConfig().public
  const loading = useAsyncData(
    'seo:share-image',
    async () => (await siteContent.file('pages/home'))?.slides[0]?.image ?? null,
  )
  const share = computed(() => shareImageUrl(siteUrl, page().image ?? loading.data.value))
  useSeoMeta({
    title: () => page().title,
    ogTitle: () => page().title,
    description: () => shortDescription(page().description),
    ogDescription: () => shortDescription(page().description),
    ogImage: () => share.value,
    ogType: 'website',
  })
  await loading
}
