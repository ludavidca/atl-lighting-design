interface Places {
  slide: number
  paused: boolean
  photo: number
  opensOn: string
}

const places = new Map<string, Places[keyof Places]>()
const keyOf = (kind: keyof Places, where: string) => `${kind} ${where}`

export function keepPlace<K extends keyof Places>(kind: K, where: string, value: Places[K]) {
  places.set(keyOf(kind, where), value)
}

export function keptPlace<K extends keyof Places>(kind: K, where: string) {
  return places.get(keyOf(kind, where)) as Places[K] | undefined
}

export function takePlace<K extends keyof Places>(kind: K, where: string) {
  const value = keptPlace(kind, where)
  places.delete(keyOf(kind, where))
  return value
}
