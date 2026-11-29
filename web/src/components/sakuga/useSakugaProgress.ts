import { useCallback, useEffect, useRef, useState } from 'react'

export function useSakugaProgress() {
  const [value, setValue] = useState<number | null>(null)
  const running = useRef(false)
  const mounted = useRef(false)
  const resolveCompletion = useRef<(() => void) | null>(null)

  const onDone = useCallback(() => {
    const resolve = resolveCompletion.current
    resolveCompletion.current = null
    resolve?.()
  }, [])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      onDone()
    }
  }, [onDone])

  function start() {
    if (running.current) return false
    running.current = true
    setValue(0)
    return true
  }

  function reportProgress(fraction: number) {
    if (mounted.current && fraction < 1) setValue(fraction)
  }

  function finish(): Promise<void> {
    if (!mounted.current) return Promise.resolve()
    return new Promise((resolve) => {
      resolveCompletion.current = resolve
      setValue(1)
    })
  }

  function reset() {
    running.current = false
    if (mounted.current) setValue(null)
  }

  return { value, start, reportProgress, finish, onDone, reset }
}
