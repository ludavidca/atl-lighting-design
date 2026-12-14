import { publicContent, type Loader } from './usePublicContent'

const files: Record<string, Loader> =
  import.meta.server || import.meta.dev
    ? import.meta.glob('#content/**/*.json', { import: 'default' })
    : {}

export const siteContent = publicContent(files)
