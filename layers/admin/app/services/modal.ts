import { onBeforeUnmount, onMounted, type ShallowRef } from 'vue'

export function useModal(root: Readonly<ShallowRef<HTMLDialogElement | null>>) {
  let back: Element | null = null
  onMounted(() => {
    back = document.activeElement
    root.value?.showModal()
  })
  onBeforeUnmount(() => {
    root.value?.close()
    if (back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true })
  })
}
