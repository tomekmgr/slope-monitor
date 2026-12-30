/** Which hours count as good on a slope. */
export interface Limits {
  /** Lowest good wind speed, in m/s. */
  minSpeed: number
  /** Highest good wind speed, in m/s. */
  maxSpeed: number
  /** How far the wind may be from the direction the slope faces, in degrees to either side. */
  maxAngle: number
}

export interface Slope {
  /** Must be different for each slope. */
  name: string
  latitude: number
  longitude: number
  /** The compass direction the slope faces, in degrees: 0 is north, 90 east, 180 south, 270 west. */
  facing: number
  /** Only the limits that differ from the default ones. */
  limits?: Partial<Limits>
  /** True if `facing` is only an estimate. The page then says so. */
  facingEstimated?: boolean
}

export const defaultLimits: Limits = { minSpeed: 6, maxSpeed: 18, maxAngle: 30 }

/** How many good hours in a row make a window that is worth the drive. */
export const minWindowHours = 2

/** The slopes on the page. */
export const slopes: Slope[] = [
  // Faces the sea. The exact angle is from how the coast runs here.
  { name: 'Mierzeja Wiślana', latitude: 54.44362, longitude: 19.60229, facing: 325 },
  // Estimated from terrain heights.
  { name: 'Betlejem', latitude: 54.65057, longitude: 18.42663, facing: 165, facingEstimated: true },
  // The levee runs roughly north to south here, so it faces west or east. West is a guess.
  { name: 'Wał Wiślany', latitude: 54.17134, longitude: 18.83021, facing: 270, facingEstimated: true },
  // Estimated from terrain heights.
  { name: 'Mechelinki', latitude: 54.60135, longitude: 18.52126, facing: 60, facingEstimated: true },
]
