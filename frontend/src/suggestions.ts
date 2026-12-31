import type { Slope } from './slopes'
import places from './suggestions.json'

/** An edge in the terrain that may suit F3F. Nobody has checked it. */
export interface Suggestion {
  latitude: number
  longitude: number
  /** The compass direction it faces, in degrees. */
  facing: number
  /** How much the ground drops within 40 m of the edge, in meters. */
  drop: number
}

/** Found in the terrain model of Poland. The README says how. */
export const suggestions: Suggestion[] = places.map(([latitude, longitude, facing, drop]) => ({
  latitude: latitude!,
  longitude: longitude!,
  facing: facing!,
  drop: drop!,
}))

const metersPerDegree = 111_320

/** The distance in meters. Good enough for places near each other. */
export function distance(a: Pick<Slope, 'latitude' | 'longitude'>, b: Pick<Slope, 'latitude' | 'longitude'>): number {
  const north = a.latitude - b.latitude
  const east = (a.longitude - b.longitude) * Math.cos((a.latitude * Math.PI) / 180)
  return Math.hypot(north, east) * metersPerDegree
}

/** Closer than this, a suggestion is most likely a slope that is already in the list. */
const sameSlope = 500

export const newSuggestions = (slopes: Slope[]): Suggestion[] =>
  suggestions.filter((suggestion) => slopes.every((slope) => distance(suggestion, slope) > sameSlope))
