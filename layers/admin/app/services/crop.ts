import type { Image } from '../../../../shared/schema/content'
import type { Refusal } from '../logic/uploads'
import type { useEditor } from './editor'

export function usePhotoTools(editor: ReturnType<typeof useEditor>) {
  const cropping = ref<Image>()
  const saving = ref(false)
  const problem = ref<string>()
  const refused = ref<Refusal[]>([])

  async function save(image: Image) {
    saving.value = true
    problem.value = undefined
    const found = await editor.editSharedPhoto(image)
    saving.value = false
    if (found) problem.value = found[editor.lang.value]
    else cropping.value = undefined
  }

  return {
    cropping,
    saving,
    problem,
    refused,
    save,
    add(target: string, files: File[]) {
      refused.value = editor.addFiles(target, files.slice(0, 1))
    },
    addMany(target: string, files: File[]) {
      refused.value = editor.addFiles(target, files)
    },
    job: (target: string) => editor.jobs.value.find((job) => job.project === target),
    url: (image: Image | undefined) => (image ? editor.photoUrl(image) : undefined),
    original: (image: Image) =>
      editor.photoUrl({ id: image.id, width: image.width, height: image.height }, 'large'),
    edited: (image: Image) => editor.photoUrl(image, 'large'),
  }
}
