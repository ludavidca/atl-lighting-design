import { year } from '../../../../shared/schema/content'

export interface YearBounds {
  min: number
  max: number
}

export const yearBounds = (thisYear: number): YearBounds => ({
  min: Number(year.minValue),
  max: Math.min(Number(year.maxValue), thisYear + 1),
})

export function typedYear(text: string, bounds: YearBounds): number | null | 'invalid' {
  const trimmed = text.trim()
  if (!trimmed) return null
  if (!/^\d{4}$/.test(trimmed)) return 'invalid'
  const value = Number(trimmed)
  return value >= bounds.min && value <= bounds.max ? value : 'invalid'
}

export function steppedYear(
  current: number | undefined,
  step: number,
  bounds: YearBounds,
  thisYear: number,
): number {
  const next = current === undefined ? thisYear : current + step
  return Math.min(bounds.max, Math.max(bounds.min, next))
}
