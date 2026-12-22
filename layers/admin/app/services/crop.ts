import type { Image, Text } from '../../../../shared/schema/content'
import type { useEditor } from './editor'

type Cropping =
  | { kind: 'closed' }
  | { kind: 'editing' | 'saving'; photo: Image }
  | { kind: 'failed'; photo: Image; problem: Text }

export function usePhotoTools(editor: ReturnType<typeof useEditor>) {
  const cropping = ref<Cropping>({ kind: 'closed' })

  const close = () => {
    cropping.value = { kind: 'closed' }
  }

  return {
    crop(photo: Image | undefined) {
      if (photo) cropping.value = { kind: 'editing', photo }
    },
    cropDialog: computed(() => {
      const now = cropping.value
      if (now.kind === 'closed') return undefined
      const { id, width, height } = now.photo
      return {
        photo: now.photo,
        original: editor.photoUrl({ id, width, height }, 'large'),
        edited: editor.photoUrl(now.photo, 'large'),
        lang: editor.lang.value,
        saving: now.kind === 'saving',
        problem: now.kind === 'failed' ? now.problem[editor.lang.value] : undefined,
      }
    }),
    onCrop: {
      close,
      async save(image: Image) {
        if (cropping.value.kind === 'closed') return
        const { photo } = cropping.value
        cropping.value = { kind: 'saving', photo }
        const problem = await editor.editSharedPhoto(image)
        if (problem) cropping.value = { kind: 'failed', photo, problem }
        else close()
      },
    },
    uploads(target: string) {
      const jobs = editor.jobs.value.filter((job) => job.project === target)
      const retryable = jobs.filter((job) => editor.canRetry(job.key)).map((job) => job.key)
      return { jobs, retryable }
    },
    onUploads: {
      retry: (key: string) => {
        void editor.retry(key)
      },
      dismiss: (key: string) => {
        editor.removeJob(key)
      },
    },
    url: (image: Image | undefined) => (image ? editor.photoUrl(image) : undefined),
  }
}
