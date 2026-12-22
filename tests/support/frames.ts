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
  photoLevels?: number[]
  unseen?: boolean
}

export interface FrameRules {
  expectedMs: number
  slackMs?: number
  timed?: boolean
  throughAnotherPage?: boolean
  throughDark?: boolean
  startsInLowLight?: boolean
}

const BLANK = 0.004
const SETTLED = 0.05
const NOISE = 0.002
const TOO_SMALL_TO_TIME = 0.003
const SITE_BACKGROUND = 11 / 255
const LOW_LIGHT_FLOOR = 0.15
const DARKER_BY = 0.03
const BRIGHTER_BY = 0.25
const MOVED_PX = 1
const LOW_LIGHT_START = 0.5
const LIT = 0.03
const SHOWS = 0.01

const meanDiff = (a: number[], b: number[]) =>
  a.reduce((sum, value, i) => sum + Math.abs(value - (b[i] ?? 0)), 0) / a.length

const sameBox = (a: Box | null, b: Box | null) =>
  a === null || b === null
    ? a === b
    : Math.abs(a.x - b.x) <= MOVED_PX &&
      Math.abs(a.y - b.y) <= MOVED_PX &&
      Math.abs(a.width - b.width) <= MOVED_PX &&
      Math.abs(a.height - b.height) <= MOVED_PX

function flash(frame: Frame, before: Frame, after: Frame, dark: boolean): string | undefined {
  const side = Math.round(Math.sqrt(frame.cells.length))
  for (let i = 0; i < frame.cells.length; i++) {
    const value = frame.cells[i]
    const low = Math.min(before.cells[i], after.cells[i])
    const high = Math.max(before.cells[i], after.cells[i])
    const lit = value - SITE_BACKGROUND
    const kind =
      value > high + BRIGHTER_BY
        ? 'white'
        : lit < (low - SITE_BACKGROUND) * LOW_LIGHT_FLOOR && low - value > DARKER_BY
          ? 'black'
          : undefined
    if (kind && !(dark && kind === 'black')) {
      const where = `row ${Math.floor(i / side) + 1}, column ${(i % side) + 1}`
      const levels = [value, before.cells[i], after.cells[i]].map((v) => v.toFixed(2))
      return `${kind} flash at ${frame.t} ms (${where}: ${levels[0]}, ends ${levels[1]} and ${levels[2]})`
    }
  }
  return undefined
}

function changeTook(frames: Frame[]) {
  const first = frames[0]
  const last = frames[frames.length - 1]
  const change = meanDiff(first.cells, last.cells)
  if (change < TOO_SMALL_TO_TIME) return undefined
  let settled = frames.length - 1
  while (
    settled > 0 &&
    meanDiff(frames[settled - 1].cells, last.cells) < Math.max(change * SETTLED, NOISE)
  )
    settled--
  let began = 1
  while (
    began < settled &&
    meanDiff(frames[began].cells, first.cells) < Math.max(change * SETTLED, NOISE)
  )
    began++
  return {
    least: Math.max(0, frames[settled - 1].t - frames[began].t),
    most: frames[settled].t - frames[began - 1].t,
  }
}

export function analyseFrames(frames: Frame[], rules: FrameRules): string[] {
  if (frames.length < 2) return ['too few frames to judge the transition']
  const seen = frames.filter((frame, i) => !frame.unseen || i === 0 || i === frames.length - 1)
  const before = seen[0]
  const after = seen[seen.length - 1]
  const problems: string[] = []

  for (const frame of seen.slice(1, -1)) {
    const found = rules.throughAnotherPage
      ? undefined
      : flash(frame, before, after, !!rules.throughDark)
    if (found) problems.push(found)
    if (
      !rules.throughDark &&
      frame.spread < BLANK &&
      before.spread >= BLANK &&
      after.spread >= BLANK
    )
      problems.push(`blank frame at ${frame.t} ms`)
  }

  for (const [name, box] of Object.entries(before.still)) {
    const moved = frames.find((frame) => !sameBox(frame.still[name] ?? null, box))
    if (moved) problems.push(`${name} moved at ${moved.t} ms`)
  }

  after.photos?.forEach((spread, i) => {
    if (spread < BLANK) problems.push(`photo area ${i + 1} is still empty at the end`)
  })

  if (rules.startsInLowLight)
    after.photoLevels?.forEach((level, i) => {
      const name = `photo area ${i + 1}`
      const lit = (f: Frame) => (f.photoLevels?.[i] ?? 0) - SITE_BACKGROUND
      const end = level - SITE_BACKGROUND
      const first = frames.slice(1, -1).find((f) => lit(f) >= SHOWS)
      if (end < LIT) problems.push(`${name} ends too dark (${end.toFixed(2)}) to judge its start`)
      else if (!first)
        problems.push(`${name} never showed before the end, so its start is unjudged`)
      else if (lit(first) > end * LOW_LIGHT_START)
        problems.push(
          `${name} first shows at ${first.t} ms in full light (${lit(first).toFixed(2)}, ends ${end.toFixed(2)})`,
        )
    })

  const took = rules.timed === false ? undefined : changeTook(frames)
  const slack = rules.slackMs ?? Math.max(150, rules.expectedMs * 0.5)
  if (took && took.least > rules.expectedMs + slack)
    problems.push(`took about ${took.least} ms, noted ${rules.expectedMs} ms`)
  if (took && took.most < rules.expectedMs - slack)
    problems.push(`took about ${took.most} ms, noted ${rules.expectedMs} ms`)

  return problems
}
