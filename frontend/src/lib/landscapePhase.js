import { getTimes } from 'suncalc'
import { farmDate } from './farmDates.js'

// Use the same Dhaka reference for public visitors and signed-in farm users.
function sunTimes(date) {
  return getTimes(date, 23.81, 90.41)
}

export function landscapePhase(now = new Date()) {
  const noon = new Date(farmDate(now) + 'T06:00:00Z')
  const { dawn, goldenHourEnd, goldenHour, dusk } = sunTimes(noon)
  if (now < dawn) return { light: 'night', until: dawn }
  if (now < goldenHourEnd) return { light: 'sunrise', until: goldenHourEnd }
  if (now < goldenHour) return { light: 'daylight', until: goldenHour }
  if (now < dusk) return { light: 'sunset', until: dusk }
  noon.setUTCDate(noon.getUTCDate() + 1)
  return { light: 'night', until: sunTimes(noon).dawn }
}
