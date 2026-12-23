import type { Text } from '~~/shared/schema/content'

export function useLocalText() {
  const { locale } = useI18n()
  return (text: Text) => text[locale.value]
}

export function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
}
