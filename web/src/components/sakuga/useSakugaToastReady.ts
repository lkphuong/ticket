import { useSakugaElement } from './useSakugaElement.ts'

const TAG = 'sakuga-toast'
const load = () => import('../../../vendor/sakuga-vfx/toast.js')

// Reports whether the animated toast is available so the caller can keep native cards otherwise
export function useSakugaToastReady() {
  return useSakugaElement(TAG, load)
}
