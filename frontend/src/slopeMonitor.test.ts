import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App.vue'
import { loadFacings, withFacing } from './facings'
import { fetchForecast, forecastUrl, hourMs, type Hour } from './forecast'
import { compassPoint } from './format'
import { angleBetween, findWindows, rateHour, rateHours } from './rating'
import { slopes, type Slope } from './slopes'

const north: Slope = { name: 'North', latitude: 50, longitude: 19, facing: 0 }
const start = new Date(2027, 5, 1, 10).getTime()
const hour = (change: Partial<Hour> = {}): Hour => ({
  time: start,
  speed: 10,
  direction: 0,
  gust: 13,
  rain: 0,
  daylight: true,
  ...change,
})

/** What Open-Meteo answers for one place, from 10:00 on. */
const answer = (hours: { speed: number; direction: number; rain?: number }[]) => ({
  hourly: {
    time: hours.map((_, index) => start / 1000 + index * 3600),
    wind_speed_10m: hours.map(({ speed }) => speed),
    wind_direction_10m: hours.map(({ direction }) => direction),
    wind_gusts_10m: hours.map((_, index) => 20 + index),
    precipitation: hours.map(({ rain }) => rain ?? 0),
    is_day: hours.map(() => 1),
  },
})
const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.useFakeTimers({ now: start, toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  localStorage.clear()
  vi.useRealTimers()
})

test.each([
  [350, 10, 20],
  [10, 350, 20],
  [0, 360, 0],
  [90, 270, 180],
  [200, 170, 30],
])('the angle between %i° and %i° is %i°', (a, b, angle) => {
  expect(angleBetween(a, b)).toBe(angle)
})

test.each([
  [{}, 'good'],
  [{ speed: 6 }, 'good'],
  [{ speed: 18 }, 'good'],
  [{ direction: 330 }, 'good'],
  [{ direction: 30 }, 'good'],
  [{ speed: 5.9 }, 'close'],
  [{ speed: 19 }, 'close'],
  [{ direction: 320 }, 'close'],
  [{ speed: 3 }, 'bad'],
  [{ speed: 21 }, 'bad'],
  [{ direction: 180 }, 'bad'],
  [{ rain: 0.1 }, 'bad'],
  [{ daylight: false }, 'bad'],
  [{ speed: null }, 'unknown'],
])('rates %o as %s', (change, verdict) => {
  expect(rateHour(hour(change), north).verdict).toBe(verdict)
})

test("uses a slope's own limits", () => {
  const strict = { ...north, limits: { minSpeed: 12 } }
  expect(rateHour(hour({ speed: 10 }), strict)).toEqual({ verdict: 'close', reasons: ['too little wind'] })
  expect(rateHour(hour({ speed: 18 }), strict).verdict).toBe('good')
})

test('a window needs enough good hours without a gap', () => {
  const at = (index: number, change: Partial<Hour> = {}) => hour({ time: start + index * hourMs, ...change })
  const hours = rateHours([at(0), at(1, { rain: 1 }), at(2), at(3), at(4), at(5, { speed: 1 }), at(6), at(8)], north)
  const windows = findWindows(north, hours, 2)
  expect(windows.map((window) => [window.start, window.end])).toEqual([[start + 2 * hourMs, start + 5 * hourMs]])
})

test.each([
  [0, 'N'],
  [359, 'N'],
  [270, 'W'],
  [292.5, 'WNW'],
])('%d° is %s', (degrees, point) => {
  expect(compassPoint(degrees)).toBe(point)
})

test('asks for all slopes at once', () => {
  const query = new URL(forecastUrl([north, { ...north, latitude: 51.5, longitude: -2 }])).searchParams
  expect(query.get('latitude')).toBe('50,51.5')
  expect(query.get('longitude')).toBe('19,-2')
  expect(query.get('wind_speed_unit')).toBe('ms')
})

test('takes gusts and rain from the next entry, and reads an answer for one slope', async () => {
  fetchMock.mockResolvedValue(
    Response.json(
      answer([
        { speed: 7, direction: 0 },
        { speed: 8, direction: 0, rain: 2 },
      ]),
    ),
  )
  expect(await fetchForecast([north])).toEqual([[hour({ speed: 7, gust: 21, rain: 2 })]])
})

test('shows the windows and the hours', async () => {
  // The first slope gets good wind for 3 hours, the others none.
  fetchMock.mockResolvedValue(
    Response.json(
      slopes.map((slope, index) => answer(Array(4).fill({ speed: index === 0 ? 9 : 1, direction: slope.facing }))),
    ),
  )
  const page = mount(App)
  await flushPromises()

  const windows = page.findAll('.windows li')
  expect(windows).toHaveLength(1)
  expect(windows[0]!.text()).toContain('10:00–13:00')
  expect(windows[0]!.text()).toContain(slopes[0]!.name)
  expect(page.findAll('.grid .good')).toHaveLength(3)
  expect(page.findAll('.grid .bad')).toHaveLength(3 * (slopes.length - 1))

  await page.find('.grid .bad').trigger('click')
  expect(page.find('.detail').text()).toContain('too little wind')
  page.unmount()
})

test('says why there is no forecast, and tries again', async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ error: true, reason: 'Out of range.' }, { status: 400 }))
  const page = mount(App)
  await flushPromises()
  expect(page.find('[role=alert]').text()).toContain('Out of range.')

  fetchMock.mockResolvedValueOnce(Response.json(slopes.map(() => answer(Array(3).fill({ speed: 1, direction: 0 })))))
  await page.find('[role=alert] button').trigger('click')
  await flushPromises()
  expect(page.find('[role=alert]').exists()).toBe(false)
  expect(page.text()).toContain('No slope has 2 good hours')
  page.unmount()
})

test('uses a direction set on the map, keeps it for the next visit, and resets it', async () => {
  const slope = slopes[0]!
  const opposite = (slope.facing + 180) % 360
  fetchMock.mockImplementation(async () =>
    Response.json(slopes.map((_, index) => answer(Array(4).fill({ speed: index === 0 ? 9 : 1, direction: opposite })))),
  )
  let page = mount(App)
  await flushPromises()
  expect(page.findAll('.windows li')).toHaveLength(0)

  // A full turn more is the same direction.
  await page.find('.facings input').setValue(opposite + 360)
  expect(page.find<HTMLInputElement>('.facings input').element.value).toBe(String(opposite))
  expect(page.findAll('.windows li')).toHaveLength(1)
  page.unmount()

  page = mount(App)
  await flushPromises()
  expect(page.findAll('.windows li')).toHaveLength(1)
  await page.find(`[aria-label^="Reset ${slope.name}"]`).trigger('click')
  expect(page.findAll('.windows li')).toHaveLength(0)
  page.unmount()
})

test.each(['no JSON', 'null', '{"North":"west"}'])('ignores broken saved directions: %s', (saved) => {
  localStorage.setItem('slope-monitor.facings', saved)
  expect(loadFacings()).toEqual({})
})

test('a direction set by hand is no longer an estimate', () => {
  expect(withFacing({ ...north, facingEstimated: true }, { North: 90 })).toMatchObject({
    facing: 90,
    facingEstimated: false,
  })
})
