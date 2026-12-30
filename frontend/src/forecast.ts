import type { Slope } from './slopes'

/** The weather in the hour that begins at `time`. A value is null if the forecast doesn't have it. */
export interface Hour {
  /** In milliseconds since 1970. */
  time: number
  /** In m/s, 10 m above the ground. */
  speed: number | null
  /** Where the wind comes from, in degrees. */
  direction: number | null
  /** The strongest gust, in m/s. */
  gust: number | null
  /** In mm. */
  rain: number | null
  daylight: boolean
}

export const forecastDays = 7
export const hourMs = 3_600_000

type Values = (number | null)[]

interface OpenMeteoForecast {
  hourly: {
    time: number[]
    wind_speed_10m: Values
    wind_direction_10m: Values
    wind_gusts_10m: Values
    precipitation: Values
    is_day: Values
  }
}

/** See https://open-meteo.com/en/docs. */
export function forecastUrl(slopes: Slope[]): string {
  const query = new URLSearchParams({
    latitude: slopes.map((slope) => slope.latitude).join(),
    longitude: slopes.map((slope) => slope.longitude).join(),
    hourly: 'wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,is_day',
    wind_speed_unit: 'ms',
    timeformat: 'unixtime',
    forecast_days: String(forecastDays),
  })
  return `https://api.open-meteo.com/v1/forecast?${query}`
}

function toHours({ hourly }: OpenMeteoForecast): Hour[] {
  // Gusts and precipitation are for the hour before their time, so those of an hour are in the next entry.
  // The last entry has no next one, so it is left out.
  return hourly.time.slice(0, -1).map((time, index) => ({
    time: time * 1000,
    speed: hourly.wind_speed_10m[index] ?? null,
    direction: hourly.wind_direction_10m[index] ?? null,
    gust: hourly.wind_gusts_10m[index + 1] ?? null,
    rain: hourly.precipitation[index + 1] ?? null,
    daylight: hourly.is_day[index] === 1,
  }))
}

/** The hours of each slope, in the order of the slopes. */
export async function fetchForecast(slopes: Slope[]): Promise<Hour[][]> {
  if (slopes.length === 0) return []
  const response = await fetch(forecastUrl(slopes), { signal: AbortSignal.timeout(20_000) })
  const body = await response.json().catch(() => null)
  if (!response.ok || !body) throw new Error(body?.reason ?? `Open-Meteo answered with status ${response.status}.`)
  // For one place, the answer isn't a list.
  const forecasts: OpenMeteoForecast[] = Array.isArray(body) ? body : [body]
  if (forecasts.length !== slopes.length) throw new Error('Open-Meteo left out some slopes.')
  return forecasts.map(toHours)
}
