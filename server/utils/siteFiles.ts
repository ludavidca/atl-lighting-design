import { publicContent, type Loader } from '../../app/composables/usePublicContent'

export async function siteFiles() {
  const storage = useStorage('assets:content')
  const keys = (await storage.getKeys()).filter((key) => key.endsWith('.json'))
  const files: Record<string, Loader> = Object.fromEntries(
    keys.map((key) => [key.replaceAll(':', '/'), () => storage.getItem(key)]),
  )
  return publicContent(files)
}
