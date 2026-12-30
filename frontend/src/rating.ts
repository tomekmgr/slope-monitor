import { hourMs, type Hour } from './forecast'
import { defaultLimits, type Limits, type Slope } from './slopes'

/** `close` just misses a limit, so it is worth another look when the forecast changes. */
export type Verdict = 'good' | 'close' | 'bad' | 'unknown'

export interface Rating {
  verdict: Verdict
  /** What is wrong with the hour. Empty if it is good. */
  reasons: string[]
}

export interface RatedHour extends Hour, Rating {}

/** Good hours in a row on one slope. */
export interface FlyingWindow {
  slope: Slope
  start: number
  end: number
  hours: RatedHour[]
}

/** How far outside a limit is still close. */
const closeSpeed = 2
const closeAngle = 15

export const limitsOf = (slope: Slope): Limits => ({ ...defaultLimits, ...slope.limits })

/** The angle between two directions, from 0 to 180. It is 20 between 350 and 10. */
export function angleBetween(a: number, b: number): number {
  const turn = (((a - b) % 360) + 360) % 360
  return Math.min(turn, 360 - turn)
}

export function rateHour(hour: Hour, slope: Slope): Rating {
  const { speed, direction, rain } = hour
  if (!hour.daylight) return { verdict: 'bad', reasons: ['dark'] }
  if (speed === null || direction === null || rain === null) return { verdict: 'unknown', reasons: ['no forecast'] }

  const limits = limitsOf(slope)
  const angle = angleBetween(direction, slope.facing)
  const reasons: string[] = []
  if (speed < limits.minSpeed) reasons.push('too little wind')
  if (speed > limits.maxSpeed) reasons.push('too much wind')
  if (angle > limits.maxAngle) reasons.push(`wind ${Math.round(angle)}° off the slope`)
  if (rain > 0) reasons.push('rain')
  if (reasons.length === 0) return { verdict: 'good', reasons }

  const close =
    rain === 0 &&
    speed >= limits.minSpeed - closeSpeed &&
    speed <= limits.maxSpeed + closeSpeed &&
    angle <= limits.maxAngle + closeAngle
  return { verdict: close ? 'close' : 'bad', reasons }
}

export const rateHours = (hours: Hour[], slope: Slope): RatedHour[] =>
  hours.map((hour) => ({ ...hour, ...rateHour(hour, slope) }))

/** Finds at least `minHours` good hours in a row. */
export function findWindows(slope: Slope, hours: RatedHour[], minHours: number): FlyingWindow[] {
  const runs: RatedHour[][] = []
  let previous: RatedHour | undefined
  for (const hour of hours) {
    if (hour.verdict === 'good') {
      if (previous?.verdict === 'good' && hour.time - previous.time === hourMs) runs.at(-1)!.push(hour)
      else runs.push([hour])
    }
    previous = hour
  }
  return runs
    .filter((run) => run.length >= minHours)
    .map((run) => ({ slope, start: run[0]!.time, end: run.at(-1)!.time + hourMs, hours: run }))
}
