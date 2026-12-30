<script setup lang="ts">
import { computed, ref } from 'vue'
import { compassPoint, dayText, timeText } from './format'
import { limitsOf, type RatedHour, type Verdict } from './rating'
import type { Slope } from './slopes'

const props = defineProps<{ rows: { slope: Slope; hours: RatedHour[] }[]; day: string }>()

const marks: Record<Verdict, string> = { good: '✓', close: '~', bad: '×', unknown: '?' }
const verdictNames: Record<Verdict, string> = { good: 'Good', close: 'Close', bad: 'Not good', unknown: 'No forecast' }

/** The hours of the day in which at least one slope has daylight. */
const times = computed(() =>
  [
    ...new Set(
      props.rows.flatMap(({ hours }) =>
        hours.filter((hour) => hour.daylight && dayText(hour.time) === props.day).map((hour) => hour.time),
      ),
    ),
  ].sort((a, b) => a - b),
)
const table = computed(() =>
  props.rows.map(({ slope, hours }) => {
    const byTime = new Map(hours.map((hour) => [hour.time, hour]))
    return { slope, cells: times.value.map((time) => byTime.get(time)) }
  }),
)

const chosen = ref<{ slope: string; time: number }>()
const detail = computed(() => {
  const row = table.value.find(({ slope }) => slope.name === chosen.value?.slope)
  const hour = row?.cells.find((cell) => cell?.time === chosen.value?.time)
  return row && hour && { title: `${row.slope.name}, ${timeText(hour.time)}`, text: describe(hour) }
})

function limitsText(slope: Slope): string {
  const { minSpeed, maxSpeed, maxAngle } = limitsOf(slope)
  return `Faces ${compassPoint(slope.facing)} (±${maxAngle}°), ${minSpeed}–${maxSpeed} m/s`
}

function describe(hour: RatedHour): string {
  const facts = [
    hour.speed !== null && `wind ${hour.speed.toFixed(1)} m/s`,
    hour.direction !== null && `from ${compassPoint(hour.direction)} (${Math.round(hour.direction)}°)`,
    hour.gust !== null && `gusts ${hour.gust.toFixed(1)} m/s`,
    hour.rain !== null && (hour.rain > 0 ? `${hour.rain.toFixed(1)} mm of rain or snow` : 'dry'),
  ].filter(Boolean)
  const reasons = hour.reasons.length > 0 ? ` (${hour.reasons.join(', ')})` : ''
  return `${verdictNames[hour.verdict]}${reasons}: ${facts.join(', ')}.`
}
</script>

<template>
  <!-- Focusable, so that the keyboard can scroll it. -->
  <div class="grid" tabindex="0" role="region" :aria-label="`Hours of ${day}`">
    <table>
      <thead>
        <tr>
          <th scope="col">Slope</th>
          <th v-for="time in times" :key="time" scope="col">{{ timeText(time) }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="{ slope, cells } in table" :key="slope.name">
          <th scope="row">
            {{ slope.name }}
            <small class="muted limits">{{ limitsText(slope) }}</small>
            <small v-if="slope.facingEstimated" class="tag">direction estimated</small>
          </th>
          <td v-for="(hour, index) in cells" :key="times[index]">
            <button
              v-if="hour"
              type="button"
              :class="['hour', hour.verdict]"
              :title="describe(hour)"
              :aria-label="`${slope.name}, ${timeText(hour.time)}. ${describe(hour)}`"
              :aria-pressed="chosen?.slope === slope.name && chosen.time === hour.time"
              @click="chosen = { slope: slope.name, time: hour.time }"
            >
              <span class="mark">{{ marks[hour.verdict] }}</span>
              <b>{{ hour.speed === null ? '–' : Math.round(hour.speed) }}</b>
              <!-- Points where the wind blows to, so half a turn from where it comes from. -->
              <span
                class="arrow"
                :style="{ rotate: `${(hour.direction ?? 0) + 180}deg`, visibility: hour.direction === null ? 'hidden' : undefined }"
                >↑</span
              >
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
  <p class="detail" aria-live="polite">
    <template v-if="detail"><strong>{{ detail.title }}.</strong> {{ detail.text }}</template>
    <template v-else>Choose an hour to see its gusts, rain and what is wrong with it.</template>
  </p>
  <ul class="legend muted">
    <li><span class="hour good">✓</span> good</li>
    <li><span class="hour close">~</span> just outside a limit</li>
    <li><span class="hour bad">×</span> not good</li>
    <li>Numbers are m/s. Arrows point where the wind blows to.</li>
  </ul>
</template>
