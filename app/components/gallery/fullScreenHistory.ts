export const inFullScreenEntry = () =>
  (history.state as { fullScreen?: boolean } | null)?.fullScreen === true

let stepping = false
export function leaveStaleFullScreenEntry() {
  if (stepping || !inFullScreenEntry()) return
  stepping = true
  window.addEventListener('popstate', () => (stepping = false), { once: true })
  history.back()
}
