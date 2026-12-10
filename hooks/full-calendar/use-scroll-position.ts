import { DEFAULT_START_HOUR, HOUR_HEIGHT_PX } from '@/constants/full-calendar'

//* where the week and day grids open, the whole day is still there above it
export const useScrollPosition = () => {
  return DEFAULT_START_HOUR * HOUR_HEIGHT_PX
}
