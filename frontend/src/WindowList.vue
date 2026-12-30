<script setup lang="ts">
import { compassPoint, dayText, rangeText, timeText } from './format'
import type { FlyingWindow } from './rating'

defineProps<{ windows: FlyingWindow[]; minHours: number }>()
defineEmits<{ choose: [time: number] }>()

const speeds = ({ hours }: FlyingWindow) => rangeText(hours.map((hour) => hour.speed!))

/** Such as "W", or "W to NW" if the wind turns. */
function directions({ hours }: FlyingWindow): string {
  const first = compassPoint(hours[0]!.direction!)
  const last = compassPoint(hours.at(-1)!.direction!)
  return first === last ? first : `${first} to ${last}`
}

function gust({ hours }: FlyingWindow): string {
  const gusts = hours.flatMap((hour) => hour.gust ?? [])
  return gusts.length === 0 ? '' : `, gusts to ${Math.round(Math.max(...gusts))}`
}
</script>

<template>
  <h2>Good windows</h2>
  <p v-if="windows.length === 0">No slope has {{ minHours }} good hours in a row in this forecast.</p>
  <ul v-else class="windows">
    <li v-for="window in windows" :key="`${window.slope.name} ${window.start}`">
      <button type="button" @click="$emit('choose', window.start)">
        <strong>{{ dayText(window.start) }}, {{ timeText(window.start) }}–{{ timeText(window.end) }}</strong>
        <span>{{ window.slope.name }}<small v-if="window.slope.facingEstimated" class="tag">direction estimated</small></span>
        <span class="muted">{{ speeds(window) }} m/s {{ directions(window) }}{{ gust(window) }}</span>
      </button>
    </li>
  </ul>
</template>
