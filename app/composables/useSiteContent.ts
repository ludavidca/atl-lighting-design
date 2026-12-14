import { publicContent, type ContentFiles } from './usePublicContent'

const content: ContentFiles =
  import.meta.server || import.meta.dev
    ? {
        '': import.meta.glob('#content/*.json', { import: 'default' }),
        pages: import.meta.glob('#content/pages/*.json', { import: 'default' }),
        projects: import.meta.glob('#content/projects/*.json', { import: 'default' }),
        news: import.meta.glob('#content/news/*.json', { import: 'default' }),
      }
    : {}

export const siteContent = publicContent(content)
