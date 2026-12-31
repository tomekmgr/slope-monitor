import type { Slope } from './slopes'

const key = 'slope-monitor.facings'

/** The directions set on the map, by the name of the slope. They replace those in slopes.ts, in this browser only. */
export type Facings = Record<string, number>

/** A whole number of degrees from 0 to 359. */
export const wholeDegrees = (degrees: number): number => ((Math.round(degrees) % 360) + 360) % 360

export function loadFacings(): Facings {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '{}')
    return Object.fromEntries(Object.entries(saved ?? {}).filter(([, facing]) => Number.isFinite(facing)))
  } catch {
    // The browser blocks storage, or what is in it is broken.
    return {}
  }
}

/** Returns whether it worked. A browser can block storage. */
export function saveFacings(facings: Facings): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(facings))
    return true
  } catch {
    return false
  }
}

/** A direction that was set by hand is no longer an estimate. */
export const withFacing = (slope: Slope, facings: Facings): Slope =>
  Object.hasOwn(facings, slope.name) ? { ...slope, facing: facings[slope.name]!, facingEstimated: false } : slope
