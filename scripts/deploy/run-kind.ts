export type RunKind = 'content' | 'full'

export const runKind = (changed: readonly string[] | undefined): RunKind =>
  changed !== undefined &&
  changed.length > 0 &&
  changed.every((path) => path.startsWith('content/'))
    ? 'content'
    : 'full'
