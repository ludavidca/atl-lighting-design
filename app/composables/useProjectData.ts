import { projectIndex, projectPage, summary } from './useProjects'
import { siteContent } from './useSiteContent'

async function projectList() {
  const [projects, categories, order] = await Promise.all([
    siteContent.projects(),
    siteContent.file('categories'),
    siteContent.file('order'),
  ])
  return projectIndex(projects, categories, order)
}

export async function useProjectList() {
  const { data } = await useAsyncData(
    'projects',
    async () => {
      const { ordered, categories } = await projectList()
      return { projects: ordered.map(summary), categories }
    },
    { default: () => ({ projects: [], categories: [] }) },
  )
  return data
}

export async function useProject(slug: string) {
  const { data } = await useAsyncData(`project:${slug}`, async () => {
    const [{ ordered, categories }, awards] = await Promise.all([
      projectList(),
      siteContent.file('awards'),
    ])
    return projectPage(ordered, categories, awards, slug)
  })
  return data
}

export function useCategoryMemory() {
  return useState<string | null>('projects:category', () => null)
}

export interface Carried {
  slug: string | null
  top: number
}

export function useCarriedPhoto() {
  return useState<Carried>('projects:carried', () => ({ slug: null, top: 0 }))
}
