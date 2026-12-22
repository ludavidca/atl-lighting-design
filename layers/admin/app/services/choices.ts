import { listProjects } from '../logic/editing'
import type { useEditor } from './editor'

export function useProjectChoices(editor: ReturnType<typeof useEditor>) {
  return computed(() =>
    (editor.draft.value ? listProjects(editor.draft.value) : []).map((project) => ({
      slug: project.slug,
      name: project.title[editor.lang.value] || project.title.en,
      url: project.cover ? editor.photoUrl(project.cover) : undefined,
    })),
  )
}
