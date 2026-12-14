import type { Text } from '~~/shared/schema/content'

export function useLocalText() {
  const { locale } = useI18n()
  return (text: Text) => text[locale.value]
}
