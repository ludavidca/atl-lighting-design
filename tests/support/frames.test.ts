import { describe, expect, it } from 'vitest'
import { analyseFrames, type Frame } from './frames'

const header = { x: 0, y: 0, width: 1440, height: 76 }

function frame(t: number, level: number, extra: Partial<Frame> = {}): Frame {
  return {
    t,
    cells: Array.from({ length: 16 }, (_, i) => level + (i % 4) * 0.02),
    spread: 0.08,
    still: { header },
    ...extra,
  }
}

const dissolve = (from: number, to: number, ms: number, step = 35) => {
  const frames: Frame[] = []
  for (let t = 0; t <= ms + 400; t += step) {
    const k = Math.min(1, t / ms)
    frames.push(frame(t, from + (to - from) * k))
  }
  return frames
}

describe('transition frame analysis', () => {
  it('passes a clean dissolve that takes the noted time', () => {
    expect(analyseFrames(dissolve(0.3, 0.1, 320), { expectedMs: 320 })).toEqual([])
  })

  it('fails a white flash', () => {
    const frames = dissolve(0.1, 0.12, 320)
    frames[4] = frame(frames[4]!.t, 0.85)
    expect(analyseFrames(frames, { expectedMs: 320 })).toEqual([
      expect.stringMatching(/^white flash at 140 ms/),
    ])
  })

  it('fails a black flash', () => {
    const frames = dissolve(0.3, 0.25, 320)
    frames[5] = frame(frames[5]!.t, 0.02)
    expect(analyseFrames(frames, { expectedMs: 320 })).toEqual([
      expect.stringMatching(/^black flash at 175 ms/),
    ])
  })

  it('fails a black flash over one part of the screen only', () => {
    const frames = dissolve(0.4, 0.3, 320)
    const dark = frame(frames[3]!.t, 0.37)
    dark.cells[5] = 0.01
    frames[3] = dark
    expect(analyseFrames(frames, { expectedMs: 320 })).toEqual([
      expect.stringMatching(/^black flash at 105 ms/),
    ])
  })

  it('passes entries that come up from low light', () => {
    const frames = dissolve(0.3, 0.32, 320)
    const low = frame(frames[3]!.t, 0.3)
    low.cells[5] = 11 / 255 + 0.2 * (low.cells[5]! - 11 / 255)
    frames[3] = low
    expect(analyseFrames(frames, { expectedMs: 320 }).filter((p) => p.includes('flash'))).toEqual(
      [],
    )
  })

  it('fails a part of the screen that drops to the background', () => {
    const frames = dissolve(0.3, 0.32, 320)
    const empty = frame(frames[3]!.t, 0.3)
    empty.cells[5] = 11 / 255
    frames[3] = empty
    expect(analyseFrames(frames, { expectedMs: 320 })).toContainEqual(
      expect.stringMatching(/^black flash at 105 ms/),
    )
  })

  it('times the change from when it starts, not from the action', () => {
    const frames = [
      frame(0, 0.3),
      frame(150, 0.3),
      ...dissolve(0.3, 0.1, 320)
        .slice(1)
        .map((f) => ({ ...f, t: f.t + 150 })),
    ]
    expect(analyseFrames(frames, { expectedMs: 320, slackMs: 60 })).toEqual([])
  })

  it('does not blame the timing on a gap in the recording', () => {
    const frames = dissolve(0.3, 0.1, 320).filter((f) => f.t < 140 || f.t >= 700)
    expect(analyseFrames(frames, { expectedMs: 320 })).toEqual([])
  })

  it('still fails a change that took far too long despite a gap', () => {
    const frames = dissolve(0.3, 0.1, 1600).filter((f) => f.t < 140 || f.t > 400)
    expect(analyseFrames(frames, { expectedMs: 320 })).toEqual([
      expect.stringMatching(/^took about \d+ ms, noted 320 ms$/),
    ])
  })

  it('does not judge frames the capture could not see', () => {
    const frames = dissolve(0.3, 0.25, 320)
    frames[5] = frame(frames[5]!.t, 0.02, { spread: 0, unseen: true })
    expect(analyseFrames(frames, { expectedMs: 320 })).toEqual([])
  })

  it('fails a blank frame', () => {
    const frames = dissolve(0.2, 0.2, 320)
    frames[2] = frame(frames[2]!.t, 0.2, { spread: 0 })
    expect(analyseFrames(frames, { expectedMs: 320 })).toContainEqual(
      expect.stringMatching(/^blank frame at 70 ms/),
    )
  })

  it('fails a photo area still empty at the end', () => {
    const frames = dissolve(0.3, 0.2, 320)
    frames[frames.length - 1] = { ...frames[frames.length - 1]!, photos: [0.1, 0] }
    expect(analyseFrames(frames, { expectedMs: 320 })).toEqual([
      'photo area 2 is still empty at the end',
    ])
  })

  it('fails when a part that should stay still moves', () => {
    const frames = dissolve(0.2, 0.1, 320)
    frames[3] = frame(frames[3]!.t, 0.15, { still: { header: { ...header, y: 6 } } })
    expect(analyseFrames(frames, { expectedMs: 320 })).toEqual([
      expect.stringMatching(/^header moved at 105 ms/),
    ])
  })

  it('fails when a part that should stay still disappears', () => {
    const frames = dissolve(0.2, 0.1, 320)
    frames[3] = frame(frames[3]!.t, 0.15, { still: { header: null } })
    expect(analyseFrames(frames, { expectedMs: 320 })).toEqual([
      expect.stringMatching(/^header moved at 105 ms/),
    ])
  })

  it('fails a transition much longer than noted', () => {
    expect(analyseFrames(dissolve(0.3, 0.1, 900), { expectedMs: 320 })).toEqual([
      expect.stringMatching(/^took about \d+ ms, noted 320 ms/),
    ])
  })

  it('fails a transition much shorter than noted', () => {
    expect(analyseFrames(dissolve(0.3, 0.1, 35), { expectedMs: 640 })).toEqual([
      expect.stringMatching(/^took about \d+ ms, noted 640 ms/),
    ])
  })

  it('takes a wider allowance when the check gives one', () => {
    expect(analyseFrames(dissolve(0.3, 0.1, 900), { expectedMs: 600, slackMs: 400 })).toEqual([])
    expect(analyseFrames(dissolve(0.3, 0.1, 900), { expectedMs: 600, slackMs: 100 })).toHaveLength(
      1,
    )
  })

  it('passes an instant change when nothing should move', () => {
    const frames = [frame(0, 0.3), ...dissolve(0.1, 0.1, 0).map((f) => ({ ...f, t: f.t + 30 }))]
    expect(analyseFrames(frames, { expectedMs: 0 })).toEqual([])
  })

  it('does not judge the time of a change too small to see', () => {
    expect(analyseFrames(dissolve(0.2, 0.201, 900), { expectedMs: 0 })).toEqual([])
  })

  it('needs at least two frames', () => {
    expect(analyseFrames([frame(0, 0.2)], { expectedMs: 0 })).toEqual([
      'too few frames to judge the transition',
    ])
  })
})
