import { neighbours, orderProjects, shownCategories, type ProjectSummary } from './useProjects'
import { siteContent } from './useSiteContent'

const summary = ({ slug, category, year, title, location, cover }: ProjectSummary) => ({
  slug,
  category,
  year,
  title,
  location,
  cover,
})

async function projectList() {
  const [projects, categories, order] = await Promise.all([
    siteContent.projects(),
    siteContent.file('categories'),
    siteContent.file('order'),
  ])
  const ordered = orderProjects(projects, order ?? {})
  return { ordered, categories: shownCategories(categories ?? [], ordered) }
}

export async function useProjectList() {
  const { data } = await useAsyncData('projects', async () => {
    const { ordered, categories } = await projectList()
    return { projects: ordered.map(summary), categories }
  })
  return computed(() => data.value ?? { projects: [], categories: [] })
}

export async function useProject(slug: string) {
  const { data } = await useAsyncData(`project:${slug}`, async () => {
    const [{ ordered, categories }, awards] = await Promise.all([
      projectList(),
      siteContent.file('awards'),
    ])
    const project = ordered.find((item) => item.slug === slug)
    if (!project) return null
    const near = neighbours(ordered.map(summary), slug)
    return {
      project,
      previous: near?.previous,
      next: near?.next,
      category: categories.find((item) => item.id === project.category)?.name,
      awards: {
        bodies: awards?.bodies ?? [],
        awards: awards?.awards.filter((award) => award.projects.includes(slug)) ?? [],
      },
    }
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
