<script setup lang="ts">
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'
import { wholeDegrees } from './facings'
import { compassPoint } from './format'
import { limitsOf } from './rating'
import type { Slope } from './slopes'
import type { Suggestion } from './suggestions'

/**
 * `slopes` have the directions in use, and `defaults` those before a change on the map, in the same order.
 * `changed` and `added` are the names of the slopes with another direction, and of those from the suggestions.
 */
const props = defineProps<{
  slopes: Slope[]
  defaults: Slope[]
  changed: string[]
  added: string[]
  suggestions: Suggestion[]
}>()
const emit = defineEmits<{
  set: [name: string, facing: number]
  reset: [name: string]
  add: [suggestion: Suggestion, name: string]
  remove: [name: string]
}>()

/** How far the handle is from its slope, in pixels at every zoom. */
const reach = 70
const element = useTemplateRef('element')
/** For a slope that faces north, east, south and west. */
const sides: Pick<L.TooltipOptions, 'direction' | 'offset'>[] = [
  { direction: 'top', offset: [0, -14] },
  { direction: 'right', offset: [14, 0] },
  { direction: 'bottom', offset: [0, 14] },
  { direction: 'left', offset: [-14, 0] },
]
/** Further out, the names would cover each other. The numbers on the handles are always there. */
const minNameZoom = 8
let map: L.Map | undefined
let shapes: { sector: L.Polygon; arrow: L.Polyline; handle: L.Marker }[] = []
const slopeLayer = L.layerGroup()
const suggestionLayer = L.layerGroup()

const showSuggestions = ref(false)
const chosen = ref<Suggestion>()
const newName = ref('')
const form = useTemplateRef('form')

const placeOf = (slope: Pick<Slope, 'latitude' | 'longitude'>) => L.latLng(slope.latitude, slope.longitude)

/** The place that is `distance` pixels from the slope in a compass direction. North is up on this map. */
function placeAt(slope: Slope, degrees: number, distance: number): L.LatLng {
  const angle = (degrees * Math.PI) / 180
  const offset = L.point(Math.sin(angle), -Math.cos(angle)).multiplyBy(distance)
  return map!.layerPointToLatLng(map!.latLngToLayerPoint(placeOf(slope)).add(offset))
}

function draw() {
  element.value!.classList.toggle('nameless', map!.getZoom() < minNameZoom)
  props.slopes.forEach((slope, index) => {
    const { sector, arrow, handle } = shapes[index]!
    const { facing } = slope
    const { maxAngle } = limitsOf(slope)
    const rim = Array.from({ length: 13 }, (_, step) => placeAt(slope, facing + maxAngle * (step / 6 - 1), reach))
    sector.setLatLngs([placeOf(slope), ...rim])
    // From the handle to the slope, like the wind, with the tip just outside the dot.
    const tip = placeAt(slope, facing, 10)
    arrow.setLatLngs([
      [placeAt(slope, facing, reach), tip],
      [placeAt(slope, facing - 22, 24), tip, placeAt(slope, facing + 22, 24)],
    ])
    handle.setLatLng(placeAt(slope, facing, reach))
    // The name goes on the far side of the handle. There it covers no other slope as long as they aren't too close.
    const east = Math.sin((facing * Math.PI) / 180)
    const side = Math.abs(east) > 0.4 ? sides[east > 0 ? 1 : 3]! : sides[facing > 90 && facing < 270 ? 2 : 0]!
    if (handle.getTooltip()?.options.direction !== side.direction) {
      const name = document.createElement('span')
      name.textContent = slope.name
      handle.unbindTooltip().bindTooltip(name, { permanent: true, opacity: 1, ...side })
    }
  })
}

function turn(index: number) {
  const slope = props.slopes[index]!
  const from = map!.latLngToLayerPoint(placeOf(slope))
  const { x, y } = map!.latLngToLayerPoint(shapes[index]!.handle.getLatLng()).subtract(from)
  if (x !== 0 || y !== 0) emit('set', slope.name, wholeDegrees((Math.atan2(x, -y) * 180) / Math.PI))
  // Also when the direction stays the same, to put the handle back at its distance.
  draw()
}

function showAll() {
  if (props.slopes.length === 0) return
  map!.fitBounds(L.latLngBounds(props.slopes.map(placeOf)), { padding: [reach + 10, reach + 10], maxZoom: 15 })
}

function show(slope: Slope) {
  map!.setView(placeOf(slope), 15)
  element.value!.scrollIntoView({ block: 'nearest' })
}

function type(slope: Slope, input: HTMLInputElement) {
  if (Number.isFinite(input.valueAsNumber)) emit('set', slope.name, wholeDegrees(input.valueAsNumber))
  // Shows 0 for 360, and the old value if the new one isn't a number.
  input.value = String(props.slopes.find(({ name }) => name === slope.name)!.facing)
}

/** Draws the slopes anew, after one was added or removed. */
function build() {
  slopeLayer.clearLayers()
  for (const slope of props.slopes) {
    L.circleMarker(placeOf(slope), { className: 'dot', radius: 6, interactive: false }).addTo(slopeLayer)
  }
  shapes = props.slopes.map((slope, index) => ({
    sector: L.polygon([], { className: 'sector', interactive: false }).addTo(slopeLayer),
    arrow: L.polyline([], { className: 'wind', interactive: false }).addTo(slopeLayer),
    handle: L.marker(placeOf(slope), {
      draggable: true,
      // The field below the map does the same for the keyboard.
      keyboard: false,
      // Stays above the suggestions.
      zIndexOffset: 10_000,
      icon: L.divIcon({ className: 'handle', iconSize: [32, 32], html: String(index + 1) }),
      title: `Drag to where good wind for ${slope.name} comes from`,
    })
      .on('drag', () => turn(index))
      .addTo(slopeLayer),
  }))
  draw()
}

function buildSuggestions() {
  suggestionLayer.clearLayers()
  if (!showSuggestions.value) return
  for (const suggestion of props.suggestions) {
    const { facing, drop } = suggestion
    const icon = document.createElement('span')
    icon.textContent = '↑'
    // Like the wind that blows onto the slope.
    icon.style.transform = `rotate(${facing + 180}deg)`
    const text = `Suggested slope, ${Math.round(drop)} m, faces ${compassPoint(facing)}`
    L.marker(placeOf(suggestion), {
      icon: L.divIcon({ className: 'suggestion', iconSize: [24, 24], html: icon }),
      title: text,
      alt: text,
    })
      .on('click', () => choose(suggestion))
      .addTo(suggestionLayer)
  }
}

async function choose(suggestion: Suggestion) {
  chosen.value = suggestion
  newName.value = ''
  // Leaflet measures the form when the popup opens.
  await nextTick()
  // The popup shows the form of this component, so Vue keeps it up to date.
  L.popup({ offset: [0, -8] }).setLatLng(placeOf(suggestion)).setContent(form.value!).openOn(map!)
}

function add() {
  emit('add', chosen.value!, newName.value)
  map!.closePopup()
}

onMounted(() => {
  map = L.map(element.value!, { scrollWheelZoom: false })
  // Until the map is in use, the wheel scrolls the page.
  map.on('focus', () => map!.scrollWheelZoom.enable())
  map.on('blur', () => map!.scrollWheelZoom.disable())
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    // OpenStreetMap refuses requests that don't say which site they come from, and nginx.conf turns that off.
    referrerPolicy: 'strict-origin-when-cross-origin',
  }).addTo(map)
  showAll()

  slopeLayer.addTo(map)
  suggestionLayer.addTo(map)
  build()
  map.on('zoomend', draw)
})
onUnmounted(() => map?.remove())
watch(
  () => props.slopes,
  (slopes, before) => {
    const same = slopes.length === before.length && slopes.every(({ name }, index) => name === before[index]!.name)
    if (same) draw()
    else build()
  },
)
watch([() => props.suggestions, showSuggestions], buildSuggestions)
</script>

<template>
  <p>
    Drag a round handle to the side that good wind <strong>comes from</strong>. The arrow shows the wind blowing onto the
    slope, and the shaded part is the range that counts as good.
  </p>
  <p>
    <label><input v-model="showSuggestions" type="checkbox" /> Show {{ suggestions.length }} suggested slopes</label>
    <br />
    <small class="muted">
      Edges found in terrain data from Zbiornik to Mierzeja Wiślana. Nobody has checked them for trees, access, landing
      room or whether you may fly there.
    </small>
  </p>
  <div ref="element" class="map" role="region" aria-label="Map of the slopes"></div>
  <div hidden>
    <form ref="form" class="suggest" @submit.prevent="add">
      <template v-if="chosen">
        <strong>Suggested slope</strong>
        <span>Drops {{ Math.round(chosen.drop) }} m within 40 m</span>
        <span>Faces {{ compassPoint(chosen.facing) }} ({{ chosen.facing }}°)</span>
        <label>Name <input v-model="newName" type="text" maxlength="60" placeholder="New slope" /></label>
        <button type="submit">Add to my slopes</button>
      </template>
    </form>
  </div>
  <ul class="facings">
    <li v-for="(slope, index) in slopes" :key="slope.name">
      <button type="button" :title="`Zoom to ${slope.name}`" @click="show(slope)">{{ index + 1 }}. {{ slope.name }}</button>
      <label>
        from
        <input
          type="number"
          :value="slope.facing"
          :aria-label="`Degrees that good wind for ${slope.name} comes from`"
          @change="type(slope, $event.target as HTMLInputElement)"
        />°
      </label>
      <span class="point">{{ compassPoint(slope.facing) }}</span>
      <button
        v-if="changed.includes(slope.name)"
        type="button"
        :aria-label="`Reset ${slope.name} to ${defaults[index]!.facing}°`"
        @click="$emit('reset', slope.name)"
      >
        Reset to {{ defaults[index]!.facing }}°
      </button>
      <small v-else-if="slope.facingEstimated" class="tag">direction estimated</small>
      <button
        v-if="added.includes(slope.name)"
        type="button"
        :aria-label="`Remove ${slope.name}`"
        @click="$emit('remove', slope.name)"
      >
        Remove
      </button>
    </li>
  </ul>
  <p><button type="button" class="plain" @click="showAll">Show all slopes</button></p>
</template>
