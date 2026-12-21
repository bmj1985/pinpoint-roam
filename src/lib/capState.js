import { reactive } from 'vue'
import { capReached, fetchTodayLoads, needsLoads, resetTime } from './dailyCap'
import { mapLoads } from './sharedMap'
import { panoramaLoads } from './sharedPanorama'

/** What the game last read of today's Google loads. */
export const cap = reactive({ reached: false, limit: 0, resetAt: '' })

/** Reads today's loads again: each time a screen with a Start button opens. */
export async function checkCap() {
  const loads = await fetchTodayLoads()
  cap.reached = capReached(loads)
  cap.limit = loads?.limit ?? 0
  cap.resetAt = cap.reached ? resetTime() : ''
}

/**
 * Whether starting would need a map or Street View load that Google won't
 * give today. Someone already playing has both, so they carry on.
 */
export const capBlocks = () => cap.reached && needsLoads({ maps: mapLoads.count, viewers: panoramaLoads.count })
