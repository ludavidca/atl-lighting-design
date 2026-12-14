import type { Categories } from '../../../../shared/schema/content'
import { readFile, writeFile, type Draft } from './draft'
import { listProjects, slugFromName } from './editing'

export type Category = Categories[number]

const PATH = 'categories.json'
const NEW_CATEGORY = 'new-category'

export const listCategories = (draft: Draft) => readFile(draft, PATH) as Category[]

const save = (draft: Draft, list: Category[]) => writeFile(draft, PATH, list)

const isPublished = (draft: Draft, id: string) => {
  const base = draft.base.files[PATH]
  return base !== undefined && (JSON.parse(base.text) as Category[]).some((item) => item.id === id)
}

export function projectCount(draft: Draft, id: string): number {
  return listProjects(draft).filter((project) => project.category === id).length
}

export function addCategory(draft: Draft): { draft: Draft; id: string } {
  const list = listCategories(draft)
  const id = slugFromName(
    '',
    list.map((item) => item.id),
    NEW_CATEGORY,
  )
  return { draft: save(draft, [...list, { id, name: { en: '', cn: '' } }]), id }
}

export function renameCategory(draft: Draft, id: string, lang: 'en' | 'cn', text: string): Draft {
  return save(
    draft,
    listCategories(draft).map((item) =>
      item.id === id ? { ...item, name: { ...item.name, [lang]: text } } : item,
    ),
  )
}

export function settleCategoryId(draft: Draft, id: string): Draft {
  const list = listCategories(draft)
  if (isPublished(draft, id) || projectCount(draft, id) > 0) return draft
  const others = list.map((item) => item.id).filter((item) => item !== id)
  return save(
    draft,
    list.map((item) =>
      item.id === id ? { ...item, id: slugFromName(item.name.en, others, NEW_CATEGORY) } : item,
    ),
  )
}

export function moveCategory(draft: Draft, from: number, to: number): Draft {
  const list = [...listCategories(draft)]
  list.splice(to, 0, ...list.splice(from, 1))
  return save(draft, list)
}

export function deleteCategory(draft: Draft, id: string): Draft | 'in-use' {
  if (projectCount(draft, id) > 0) return 'in-use'
  return save(
    draft,
    listCategories(draft).filter((item) => item.id !== id),
  )
}
