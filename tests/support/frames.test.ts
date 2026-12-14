import { describe, expect, it } from 'vitest'
import { analyseFrames, type Frame } from './frames'

const header = { x: 0, y: 0, width: 1440, height: 76 }
const BACKGROUND = 11 / 255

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
  for (let t = 0; t <= ms + 400; t += step)
    frames.push(frame(t, from + (to - from) * Math.min(1, t / ms)))
  return frames
}

const withFrame = (frames: Frame[], i: number, replace: (t: number) => Frame) => {
  frames[i] = replace(frames[i].t)
  return frames
}

const oneCell = (level: number, cell: number) => (t: number) => {
  const f = frame(t, 0.3)
  f.cells[5] = cell === -1 ? level : BACKGROUND + cell * (f.cells[5] - BACKGROUND)
  return f
}

describe('flashes and empty frames', () => {
  it.each([
    [
      'a white flash',
      withFrame(dissolve(0.1, 0.12, 320), 4, (t) => frame(t, 0.85)),
      'white flash at 140 ms',
    ],
    [
      'a black flash',
      withFrame(dissolve(0.3, 0.25, 320), 5, (t) => frame(t, 0.02)),
      'black flash at 175 ms',
    ],
    [
      'one part dropping to the background',
      withFrame(dissolve(0.3, 0.32, 320), 3, oneCell(BACKGROUND, -1)),
      'black flash at 105 ms',
    ],
    [
      'a blank frame',
      withFrame(dissolve(0.2, 0.2, 320), 2, (t) => frame(t, 0.2, { spread: 0 })),
      'blank frame at 70 ms',
    ],
  ])('fails %s', (_, frames, problem) => {
    expect(analyseFrames(frames, { expectedMs: 320 })).toContainEqual(
      expect.stringMatching(new RegExp(`^${problem}`)),
    )
  })

  it.each([
    [
      'entries coming up from low light',
      withFrame(dissolve(0.3, 0.32, 320), 3, oneCell(0, 0.2)),
      {},
    ],
    [
      'another page shown on the way, when the move passes through one',
      withFrame(dissolve(0.3, 0.3, 320), 3, (t) => frame(t, 0.02)),
      { throughAnotherPage: true },
    ],
    [
      'frames the capture could not see',
      withFrame(dissolve(0.3, 0.25, 320), 5, (t) => frame(t, 0.02, { spread: 0, unseen: true })),
      {},
    ],
  ])('does not count %s', (_, frames, rules) => {
    expect(
      analyseFrames(frames, { expectedMs: 320, ...rules }).filter((p) => /flash|blank/.test(p)),
    ).toEqual([])
  })

  it('fails a photo area still empty at the end', () => {
    const frames = dissolve(0.3, 0.2, 320)
    frames[frames.length - 1] = { ...frames[frames.length - 1], photos: [0.1, 0] }
    expect(analyseFrames(frames, { expectedMs: 320 })).toEqual([
      'photo area 2 is still empty at the end',
    ])
  })

  it.each([
    ['passes', 0.03, []],
    ['fails', 0.1, ['photo area 1 first shows at 35 ms in full light (0.10, ends 0.12)']],
  ])(
    '%s when a photo should start in low light and first shows at %s contrast',
    (_, start, expected) => {
      const frames = dissolve(0.3, 0.3, 320).map((f, i) => ({ ...f, photos: [i === 0 ? 0 : 0.12] }))
      frames[1] = { ...frames[1], photos: [start] }
      expect(
        analyseFrames(frames, { expectedMs: 320, timed: false, startsInLowLight: true }),
      ).toEqual(expected)
    },
  )

  it('leaves alone a photo area still dark at the end', () => {
    const frames = dissolve(0.3, 0.3, 320).map((f, i) => ({ ...f, photos: [i === 0 ? 0 : 0.01] }))
    expect(
      analyseFrames(frames, { expectedMs: 320, timed: false, startsInLowLight: true }),
    ).toEqual([])
  })

  it('cannot judge the start of a photo that shows only at the end', () => {
    const frames = dissolve(0.3, 0.3, 320).map((f) => ({ ...f, photos: [0] }))
    frames[frames.length - 1] = { ...frames[frames.length - 1], photos: [0.12] }
    expect(
      analyseFrames(frames, { expectedMs: 320, timed: false, startsInLowLight: true }),
    ).toEqual(['photo area 1 never showed before the end, so its start is unjudged'])
  })
})

describe('parts that should stay still', () => {
  it.each([
    ['moves', { ...header, y: 6 }],
    ['disappears', null],
  ])('fails when one %s', (_, box) => {
    const frames = withFrame(dissolve(0.2, 0.1, 320), 3, (t) =>
      frame(t, 0.15, { still: { header: box } }),
    )
    expect(analyseFrames(frames, { expectedMs: 320 })).toEqual(['header moved at 105 ms'])
  })
})

describe('timing', () => {
  const late = [
    frame(0, 0.3),
    frame(150, 0.3),
    ...dissolve(0.3, 0.1, 320)
      .slice(1)
      .map((f) => ({ ...f, t: f.t + 150 })),
  ]
  const instant = [frame(0, 0.3), ...dissolve(0.1, 0.1, 0).map((f) => ({ ...f, t: f.t + 30 }))]

  it.each([
    ['the noted time', dissolve(0.3, 0.1, 320), { expectedMs: 320 }],
    ['the noted time, counted from when the change starts', late, { expectedMs: 320, slackMs: 60 }],
    [
      'an unknown time inside a gap in the recording',
      dissolve(0.3, 0.1, 320).filter((f) => f.t < 140 || f.t >= 700),
      { expectedMs: 320 },
    ],
    ['a time within a wider allowance', dissolve(0.3, 0.1, 900), { expectedMs: 600, slackMs: 400 }],
    ['an instant change', instant, { expectedMs: 0 }],
    ['a change too small to time', dissolve(0.2, 0.201, 900), { expectedMs: 0 }],
    ['any time when timing is off', dissolve(0.3, 0.1, 900), { expectedMs: 320, timed: false }],
  ])('passes %s', (_, frames, rules) => {
    expect(analyseFrames(frames, rules)).toEqual([])
  })

  it.each([
    ['much longer', dissolve(0.3, 0.1, 900), { expectedMs: 320 }],
    ['much shorter', dissolve(0.3, 0.1, 35), { expectedMs: 640 }],
    [
      'longer even across a gap',
      dissolve(0.3, 0.1, 1600).filter((f) => f.t < 140 || f.t > 400),
      { expectedMs: 320 },
    ],
    ['outside a narrow allowance', dissolve(0.3, 0.1, 900), { expectedMs: 600, slackMs: 100 }],
  ])('fails a change %s than noted', (_, frames, rules) => {
    expect(analyseFrames(frames, rules)).toEqual([
      expect.stringMatching(/^took about \d+ ms, noted \d+ ms$/),
    ])
  })
})

it('needs at least two frames', () => {
  expect(analyseFrames([frame(0, 0.2)], { expectedMs: 0 })).toEqual([
    'too few frames to judge the transition',
  ])
})
