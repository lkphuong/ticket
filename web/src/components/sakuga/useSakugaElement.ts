import { useEffect, useState, useSyncExternalStore } from 'react'

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

function subscribe(onChange: () => void) {
  const preference = window.matchMedia(REDUCED_MOTION)
  preference.addEventListener('change', onChange)
  return () => preference.removeEventListener('change', onChange)
}

function allowsMotion() {
  return !window.matchMedia(REDUCED_MOTION).matches
}

export function useSakugaElement(tag: string, load: () => Promise<unknown>, supported = true) {
  const motionAllowed = useSyncExternalStore(subscribe, allowsMotion, () => false)
  const enabled = motionAllowed && supported
  const [registered, setRegistered] = useState(() => Boolean(customElements.get(tag)))

  useEffect(() => {
    if (!enabled || registered) return
    let active = true
    void load().then(
      () => { if (active) setRegistered(Boolean(customElements.get(tag))) },
      () => { /* Keep the native control available if the component cannot load. */ },
    )
    return () => { active = false }
  }, [enabled, registered, tag, load])

  return enabled && registered
}
