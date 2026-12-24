import {
  publicContent,
  type ContentFiles,
  type Folder,
} from '../../app/composables/usePublicContent'

const FOLDERS: Folder[] = ['pages', 'projects', 'news']

export async function siteFiles() {
  const storage = useStorage('assets:content')
  const keys = (await storage.getKeys()).filter((key) => key.endsWith('.json'))
  const files: ContentFiles = {}
  for (const key of keys) {
    const path = key.split(':')
    const folder = FOLDERS.find((name) => name === path[0]) ?? ''
    files[folder] = { ...files[folder], [`/${path.join('/')}`]: () => storage.getItem(key) }
  }
  return publicContent(files, () => import('../../shared/schema/content'))
}
