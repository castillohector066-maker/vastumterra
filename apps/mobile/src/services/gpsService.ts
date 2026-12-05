import { isTauri } from '@tauri-apps/api/core'
import type { GpsLocation } from '../types/detection'

export async function getCurrentLocation(): Promise<GpsLocation | null> {
  try {
    if (await isTauri()) {
      const { checkPermissions, requestPermissions, getCurrentPosition } =
        await import('@tauri-apps/plugin-geolocation')
      let perms = await checkPermissions()
      if (perms.location !== 'granted') {
        perms = await requestPermissions(['location'])
      }
      if (perms.location !== 'granted') return null
      const pos = await getCurrentPosition()
      return {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
      }
    }
    // Browser fallback
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy }),
        () => resolve(null),
        { timeout: 8000 },
      )
    })
  } catch {
    return null
  }
}
