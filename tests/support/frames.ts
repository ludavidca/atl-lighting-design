export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface Frame {
  t: number
  cells: number[]
  spread: number
  still: Record<string, Box | null>
  photos?: number[]
}

export interface FrameRules {
  expectedMs: number
}

const BLANK = 0.004
const SETTLED = 0.006
const DARKER = 0.5
const DARKER_BY = 0.03
const BRIGHTER_BY = 0.25
const MOVED_PX = 1

const meanDiff = (a: number[], b: number[]) =>
  a.reduce((sum, value, i) => sum + Math.abs(value - (b[i] ?? 0)), 0) / a.length

const sameBox = (a: Box | null, b: Box | null) =>
  a === null || b === null
    ? a === b
    : Math.abs(a.x - b.x) <= MOVED_PX &&
      Math.abs(a.y - b.y) <= MOVED_PX &&
      Math.abs(a.width - b.width) <= MOVED_PX &&
      Math.abs(a.height - b.height) <= MOVED_PX

function flash(frame: Frame, before: Frame, after: Frame): string | undefined {
  for (let i = 0; i < frame.cells.length; i++) {
    const value = frame.cells[i]!
    const low = Math.min(before.cells[i]!, after.cells[i]!)
    const high = Math.max(before.cells[i]!, after.cells[i]!)
    if (value > high + BRIGHTER_BY) return 'white'
    if (value < low * DARKER && low - value > DARKER_BY) return 'black'
  }
  return undefined
}

function settledAt(frames: Frame[]) {
  const last = frames[frames.length - 1]!
  let index = frames.length - 1
  while (index > 0 && meanDiff(frames[index - 1]!.cells, last.cells) < SETTLED) index--
  return frames[index]!.t
}

export function analyseFrames(frames: Frame[], rules: FrameRules): string[] {
  if (frames.length < 2) return ['too few frames to judge the transition']
  const before = frames[0]!
  const after = frames[frames.length - 1]!
  const problems: string[] = []

  for (const frame of frames.slice(1, -1)) {
    const kind = flash(frame, before, after)
    if (kind) problems.push(`${kind} flash at ${frame.t} ms`)
    if (frame.spread < BLANK && before.spread >= BLANK && after.spread >= BLANK)
      problems.push(`blank frame at ${frame.t} ms`)
  }

  for (const [name, box] of Object.entries(before.still)) {
    const moved = frames.find((frame) => !sameBox(frame.still[name] ?? null, box))
    if (moved) problems.push(`${name} moved at ${moved.t} ms`)
  }

  after.photos?.forEach((spread, i) => {
    if (spread < BLANK) problems.push(`photo area ${i + 1} is still empty at the end`)
  })

  const took = settledAt(frames)
  const slack = Math.max(150, rules.expectedMs * 0.5)
  if (Math.abs(took - rules.expectedMs) > slack)
    problems.push(`took about ${took} ms, noted ${rules.expectedMs} ms`)

  return problems
}
