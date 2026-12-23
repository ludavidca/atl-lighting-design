import type { Text } from '../../../../shared/schema/content'

export type Side = keyof Text

export const blank = (): Text => ({ en: '', cn: '' })

export const typed = (text: Partial<Text> | undefined, side: Side, value: string): Text => ({
  ...blank(),
  ...text,
  [side]: value,
})
