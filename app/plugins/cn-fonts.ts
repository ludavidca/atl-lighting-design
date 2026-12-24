import faces from '#cn-fonts/faces.css?inline'

export default defineNuxtPlugin((nuxtApp) => {
  const loaded = ref(import.meta.client && document.readyState === 'complete')
  if (import.meta.client && !loaded.value) {
    window.addEventListener(
      'load',
      () => {
        loaded.value = true
      },
      { once: true },
    )
  }
  useHead(() =>
    loaded.value && nuxtApp.$i18n.locale.value === 'cn'
      ? { style: [{ key: 'cn-fonts', innerHTML: faces }] }
      : {},
  )
})
