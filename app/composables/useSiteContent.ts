import { publicContent, type ContentFiles, type Schemas } from './usePublicContent'

const content: ContentFiles =
  import.meta.server || import.meta.dev
    ? {
        '': import.meta.glob('#content/*.json', { import: 'default' }),
        pages: import.meta.glob('#content/pages/*.json', { import: 'default' }),
        projects: import.meta.glob('#content/projects/*.json', { import: 'default' }),
        news: import.meta.glob('#content/news/*.json', { import: 'default' }),
      }
    : {}

const schemas: Schemas =
  import.meta.server || import.meta.dev
    ? () => import('../../shared/schema/content')
    : () => Promise.reject(new Error('Content is read only while building'))

export const siteContent = publicContent(content, schemas)
