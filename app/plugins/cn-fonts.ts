import faces from '#cn-fonts/faces.css?inline'

export default defineNuxtPlugin((nuxtApp) => {
  useHead(() =>
    nuxtApp.$i18n.locale.value === 'cn' ? { style: [{ key: 'cn-fonts', innerHTML: faces }] } : {},
  )
})
