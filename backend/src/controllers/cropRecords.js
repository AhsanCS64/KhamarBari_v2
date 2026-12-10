import { CropCycle } from '../models/CropCycle.js'
import { reject, scoped } from './herdRecords.js'

const farmDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' })
export const cropDate = (date = new Date()) => farmDay.format(date)
export const cropKey = value => value.trim().normalize('NFC').replace(/\s+/g, ' ').toLowerCase()

export async function getCropCycle(id, user, session) {
  const query = CropCycle.findOne({ ...scoped(user), _id: id })
  if (session) query.session(session)
  const cycle = await query
  if (!cycle) reject(404, 'Crop cycle not found')
  return cycle
}

export function validateCropEntry(cycle, date) {
  if (!['growing', 'completed', 'cancelled'].includes(cycle.status) || !cycle.plantedOn) {
    reject(409, 'Record planting before adding an entry')
  }
  if (date < cycle.plantedOn || date > cropDate() || (cycle.closedOn && date > cycle.closedOn)) {
    reject(400, 'Use a date within the growing period and on or before today')
  }
}

export async function touchCropCycle(cycle, session) {
  // Serialize work and harvest entries with planting and closure.
  await CropCycle.updateOne({ _id: cycle._id }, { $inc: { __v: 1 } }, { session, timestamps: false })
}
