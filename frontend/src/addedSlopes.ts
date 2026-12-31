import { wholeDegrees } from './facings'
import type { Slope } from './slopes'
import type { Suggestion } from './suggestions'

const key = 'slope-monitor.added'

const isSlope = (value: unknown): value is Slope => {
  const slope = value as Slope | null
  return (
    typeof slope?.name === 'string' &&
    Number.isFinite(slope.latitude) &&
    Number.isFinite(slope.longitude) &&
    Number.isFinite(slope.facing)
  )
}

/** The slopes added from the suggestions on the map. They come after those in slopes.ts, in this browser only. */
export function loadAdded(): Slope[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(saved) ? saved.filter(isSlope) : []
  } catch {
    // The browser blocks storage, or what is in it is broken.
    return []
  }
}

/** Returns whether it worked. A browser can block storage. */
export function saveAdded(slopes: Slope[]): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(slopes))
    return true
  } catch {
    return false
  }
}

/** Slopes are told apart by name, so a name that is taken gets a number. */
export function freeName(wanted: string, taken: string[]): string {
  const name = wanted.trim() || 'New slope'
  if (!taken.includes(name)) return name
  let number = 2
  while (taken.includes(`${name} ${number}`)) number++
  return `${name} ${number}`
}

/** The direction is from the terrain only, so it is an estimate until it is set by hand. */
export const toSlope = ({ latitude, longitude, facing }: Suggestion, name: string): Slope => ({
  name,
  latitude,
  longitude,
  facing: wholeDegrees(facing),
  facingEstimated: true,
})
