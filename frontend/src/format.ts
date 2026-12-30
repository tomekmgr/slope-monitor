const points = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']

/** The nearest of 16 compass points, such as "WNW". */
export const compassPoint = (degrees: number): string => points[Math.round((((degrees % 360) + 360) % 360) / 22.5) % 16]!

const dayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const timeFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })

/** In the time zone of the browser, like all times on the page. */
export const dayText = (time: number): string => dayFormat.format(time)
export const timeText = (time: number): string => timeFormat.format(time)

/** Such as "7–11", or "7" if all values round to the same. */
export function rangeText(values: number[]): string {
  const low = Math.round(Math.min(...values))
  const high = Math.round(Math.max(...values))
  return low === high ? `${low}` : `${low}–${high}`
}
