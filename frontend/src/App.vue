<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import DayGrid from './DayGrid.vue'
import SlopeMap from './SlopeMap.vue'
import WindowList from './WindowList.vue'
import { freeName, loadAdded, saveAdded, toSlope } from './addedSlopes'
import { loadFacings, saveFacings, withFacing, type Facings } from './facings'
import { fetchForecast, hourMs, type Hour } from './forecast'
import { dayText, timeText } from './format'
import { findWindows, rateHours } from './rating'
import { minWindowHours, slopes as fixedSlopes, type Slope } from './slopes'
import { newSuggestions, type Suggestion } from './suggestions'

/** By the name of the slope. An added slope isn't in it until its forecast is here. */
const forecast = shallowRef<Map<string, Hour[]>>()
const fetchedAt = ref(0)
const error = ref('')
const loading = ref(false)
const now = ref(Date.now())
const chosenDay = ref('')
const facings = shallowRef(loadFacings())
const saveFailed = ref(false)
const added = shallowRef(loadAdded().filter(({ name }) => fixedSlopes.every((slope) => slope.name !== name)))

const defaults = computed(() => [...fixedSlopes, ...added.value])
const slopes = computed(() => defaults.value.map((slope) => withFacing(slope, facings.value)))

function changeFacings(changed: Facings) {
  facings.value = changed
  saveFailed.value = !saveFacings(changed)
}
function resetFacing(name: string) {
  changeFacings(Object.fromEntries(Object.entries(facings.value).filter(([other]) => other !== name)))
}

function changeAdded(changed: Slope[]) {
  added.value = changed
  saveFailed.value = !saveAdded(changed)
}
function addSlope(suggestion: Suggestion, wantedName: string) {
  const name = freeName(
    wantedName,
    defaults.value.map((slope) => slope.name),
  )
  changeAdded([...added.value, toSlope(suggestion, name)])
  load()
}
function removeSlope(name: string) {
  // First the direction, so that a later slope with this name doesn't get it.
  if (Object.hasOwn(facings.value, name)) resetFacing(name)
  changeAdded(added.value.filter((slope) => slope.name !== name))
}

async function load() {
  if (loading.value) return
  loading.value = true
  const asked = defaults.value
  try {
    const hours = await fetchForecast(asked)
    forecast.value = new Map(asked.map(({ name }, index) => [name, hours[index]!]))
    fetchedAt.value = Date.now()
    error.value = ''
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : String(reason)
  } finally {
    loading.value = false
  }
  // A slope can be added while the forecast loads.
  if (!error.value && defaults.value.some((slope) => !forecast.value?.has(slope.name))) load()
}

/** Runs every minute and when the page comes back into view. The forecast itself is fetched once an hour. */
function tick() {
  if (document.hidden) return
  now.value = Date.now()
  if (now.value - fetchedAt.value >= hourMs && !error.value) load()
}

let timer: number | undefined
onMounted(() => {
  load()
  timer = window.setInterval(tick, 60_000)
  document.addEventListener('visibilitychange', tick)
})
onUnmounted(() => {
  window.clearInterval(timer)
  document.removeEventListener('visibilitychange', tick)
})

/** Without the hours that are over. */
const rows = computed(() =>
  slopes.value
    .filter((slope) => forecast.value?.has(slope.name))
    .map((slope) => ({
      slope,
      hours: rateHours(
        forecast.value!.get(slope.name)!.filter((hour) => hour.time + hourMs > now.value),
        slope,
      ),
    })),
)
const windows = computed(() =>
  rows.value
    .flatMap(({ slope, hours }) => findWindows(slope, hours, minWindowHours))
    .sort((a, b) => a.start - b.start || b.hours.length - a.hours.length),
)
/** Days with daylight left, and how many slopes have a window on each. */
const days = computed(() => {
  const names = new Set(
    rows.value
      .flatMap(({ hours }) => hours.filter((hour) => hour.daylight).map((hour) => hour.time))
      .sort((a, b) => a - b)
      .map(dayText),
  )
  return [...names].map((name) => ({
    name,
    goodSlopes: new Set(windows.value.filter((window) => dayText(window.start) === name).map(({ slope }) => slope)).size,
  }))
})
const day = computed(() => days.value.find(({ name }) => name === chosenDay.value)?.name ?? days.value[0]?.name)
const suggestions = computed(() => newSuggestions(defaults.value))
const estimated = computed(() => slopes.value.filter((slope) => slope.facingEstimated).map((slope) => slope.name))
</script>

<template>
  <header class="top"><span class="brand">Slope Monitor</span></header>
  <main>
    <h1>When to fly F3F</h1>
    <p v-if="estimated.length > 0" class="note">
      The direction of these slopes is only an estimate, so their good hours may be wrong:
      {{ estimated.join(', ') }}. <a href="#map">Set it on the map</a>.
    </p>
    <p v-if="error" class="note error" role="alert">
      Couldn't get the forecast. {{ error }}
      <template v-if="forecast">What you see is from {{ dayText(fetchedAt) }}, {{ timeText(fetchedAt) }}.</template>
      <button type="button" :disabled="loading" @click="load">Try again</button>
    </p>
    <p v-if="slopes.length === 0">There are no slopes yet. Add them in <code>frontend/src/slopes.ts</code>.</p>
    <p v-else-if="!forecast && loading" role="status">Loading the forecast…</p>

    <template v-if="forecast && slopes.length > 0">
      <WindowList :windows="windows" :min-hours="minWindowHours" @choose="chosenDay = dayText($event)" />

      <h2>Hour by hour</h2>
      <div class="days" role="group" aria-label="Day">
        <button
          v-for="{ name, goodSlopes } in days"
          :key="name"
          type="button"
          :aria-pressed="name === day"
          @click="chosenDay = name"
        >
          {{ name }}
          <small>{{ goodSlopes === 0 ? 'none good' : `✓ ${goodSlopes} good` }}</small>
        </button>
      </div>
      <DayGrid v-if="day" :key="day" :rows="rows" :day="day" />
      <p class="muted">Forecast from {{ dayText(fetchedAt) }}, {{ timeText(fetchedAt) }}. Times are in your time zone.</p>
    </template>

    <template v-if="slopes.length > 0">
      <h2 id="map">Map of the slopes</h2>
      <SlopeMap
        :slopes="slopes"
        :defaults="defaults"
        :changed="Object.keys(facings)"
        :added="added.map((slope) => slope.name)"
        :suggestions="suggestions"
        @set="(name, facing) => changeFacings({ ...facings, [name]: facing })"
        @reset="resetFacing"
        @add="addSlope"
        @remove="removeSlope"
      />
      <p v-if="saveFailed" class="note error" role="alert">
        This browser doesn't let the page save, so your changes are lost when you close it.
      </p>
      <p v-else class="muted">Changes apply at once and are saved in this browser only.</p>
    </template>
  </main>
  <!-- Open-Meteo's data is licensed under CC BY 4.0, which asks for credit. -->
  <footer class="muted">
    Weather data by <a href="https://open-meteo.com/">Open-Meteo.com</a>
    (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), rated by this page. A forecast can miss local
    effects at a slope, so check the conditions there before you fly. Suggested slopes are from the terrain model of
    <a href="https://www.geoportal.gov.pl/">GUGiK</a>, without the woods and towns in
    <a href="https://esa-worldcover.org/">ESA WorldCover</a> 2021 (© ESA WorldCover project, contains modified Copernicus
    Sentinel data, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).
  </footer>
</template>
