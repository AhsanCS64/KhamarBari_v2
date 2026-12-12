import mongoose from 'mongoose'
import { Animal } from '../models/Animal.js'
import { Enclosure } from '../models/Enclosure.js'
import { Branch } from '../models/Branch.js'
import { companyWide } from '../utils/access.js'

export function reject(statusCode, message) {
  throw Object.assign(new Error(message), { statusCode })
}

export function scoped(user) {
  const filter = { farmId: user.farmId }
  if (!companyWide(user.role)) {
    if (!user.branchId) reject(403, 'An active branch assignment is required')
    filter.branchId = user.branchId
  }
  return filter
}

export function writeRecord(work) {
  return mongoose.connection.transaction(work)
}

export async function checkBranch(branchId, user, session) {
  const assigned = scoped(user).branchId
  if (assigned) {
    if (branchId && String(branchId) !== String(assigned)) reject(403, 'Branch mismatch')
    return assigned
  }
  if (branchId && !await Branch.exists({ _id: branchId, farmId: user.farmId }).session(session)) {
    reject(400, 'Choose a branch in this farm')
  }
  return branchId
}

// Call after the individual record changes so the roster reflects the final state.
export async function adjustHabitat(id, delta, user, session) {
  if (!id) return
  const habitat = await Enclosure.findOne({ ...scoped(user), _id: id }).session(session)
  if (!habitat) reject(404, 'Habitat not found')
  const tracked = await Animal.countDocuments({ farmId: user.farmId, enclosureId: id, status: 'active' }).session(session)
  const occupied = habitat.occupied + delta
  if (occupied < tracked) reject(409, 'This change would remove a tagged animal. Select its tag or correct the habitat headcount.')
  if (occupied > habitat.capacity) reject(409, 'The habitat has reached its capacity')
  habitat.occupied = occupied
  habitat.sickCount = Math.min(habitat.sickCount, occupied)
  habitat.increment()
  await habitat.save({ session })
}
