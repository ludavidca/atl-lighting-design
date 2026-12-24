export interface TextRun {
  text: string
  family: string
  weight: string
}

export interface FontLoad {
  font: string
  text: string
}

const faceOf = ({ family, weight }: TextRun) => {
  if (family.includes('Serif SC')) return '500 1em "Noto Serif SC"'
  return Number(weight) >= 500 ? '500 1em "Noto Sans SC"' : '400 1em "Noto Sans SC"'
}

export function fontLoads(runs: TextRun[]): FontLoad[] {
  const texts = new Map<string, Set<string>>()
  for (const run of runs) {
    const characters = texts.get(faceOf(run)) ?? new Set<string>()
    for (const character of run.text) characters.add(character)
    texts.set(faceOf(run), characters)
  }
  return [...texts].map(([font, characters]) => ({ font, text: [...characters].join('') }))
}
