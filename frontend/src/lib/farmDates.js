export const FARM_TIME_ZONE = 'Asia/Dhaka'
const dateFormatter = new Intl.DateTimeFormat('en', {
  timeZone: FARM_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
})

export function farmDate(date = new Date()) {
  const parts = dateFormatter.formatToParts(date)
  const get = type => parts.find(part => part.type === type).value
  return `${get('year')}-${get('month')}-${get('day')}`
}
