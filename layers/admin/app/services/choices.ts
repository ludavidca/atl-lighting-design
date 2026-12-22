import type { Image } from '../../../../shared/schema/content'
import { findProject, listProjects } from '../logic/editing'
import type { useEditor } from './editor'

export interface Choice {
  id: string
  name: string
  photo: Image | undefined
  project: string
}

export function useProjectChoices(editor: ReturnType<typeof useEditor>) {
  return computed((): Choice[] =>
    (editor.draft.value ? listProjects(editor.draft.value) : []).map((project) => ({
      id: project.slug,
      name: project.title[editor.lang.value] || project.title.en,
      photo: project.cover,
      project: project.slug,
    })),
  )
}

export function usePhotoChoices(editor: ReturnType<typeof useEditor>) {
  const projects = useProjectChoices(editor)
  return computed(() =>
    projects.value.flatMap((project): Choice[] => {
      const images = editor.draft.value && findProject(editor.draft.value, project.id)?.images
      return (images ?? []).map((photo) => ({
        ...project,
        id: `${project.id}/${photo.id}`,
        photo,
      }))
    }),
  )
}
