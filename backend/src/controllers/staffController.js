import { randomBytes, createHash } from 'node:crypto'
import { z } from 'zod'
import { User } from '../models/User.js'
import { Branch } from '../models/Branch.js'
import { hashPassword } from '../utils/hash.js'
import { STAFF_ROLES } from '../utils/access.js'
import { objectId } from './recordFilters.js'
import { reject, writeRecord } from './herdRecords.js'

const accountInput = z.object({
  name: z.string().trim().min(2).max(100),
  contact: z.string().regex(/^01[3-9]\d{8}$/),
  role: z.enum(STAFF_ROLES),
  branchId: objectId,
})
const digest = token => createHash('sha256').update(token).digest('hex')

function setupDetails() {
  const token = randomBytes(32).toString('base64url')
  return {
    token,
    setupTokenHash: digest(token),
    setupExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  }
}

function accountFilter(req, id) {
  return { farmId: req.farmId, role: { $in: STAFF_ROLES }, ...(id && { _id: id }) }
}

async function activeBranch(id, farmId, session) {
  if (!await Branch.exists({ _id: id, farmId, status: 'active' }).session(session)) {
    reject(400, 'Choose an active branch in your farm')
  }
}

export async function listStaff(req, res, next) {
  try {
    const users = await User.find(accountFilter(req)).sort({ name: 1, _id: 1 })
    res.json({ staff: users.map(user => ({ ...user.toPublic(), accessHistory: user.accessHistory })) })
  } catch (error) { next(error) }
}

export async function createStaff(req, res, next) {
  try {
    const data = accountInput.parse(req.body)
    const { token, ...setup } = setupDetails()
    const user = await writeRecord(async session => {
      await activeBranch(data.branchId, req.farmId, session)
      const account = new User({
        ...data, ...setup, farmId: req.farmId, status: 'pending', passwordHash: null,
        accessHistory: [{ actorId: req.user._id, action: 'created', role: data.role, branchId: data.branchId }],
      })
      return account.save({ session })
    })
    res.status(201).json({ user: user.toPublic(), setupToken: token })
  } catch (error) { next(error) }
}

export async function updateStaff(req, res, next) {
  try {
    const action = z.enum(['suspend', 'issue_setup']).parse(req.body.action)
    const id = objectId.parse(req.params.id)
    const setup = action === 'issue_setup' ? setupDetails() : null
    const user = await writeRecord(async session => {
      const current = await User.findOne(accountFilter(req, id)).session(session)
      if (!current) reject(404, 'Staff account not found')
      if (setup) await activeBranch(current.branchId, req.farmId, session)
      current.status = setup ? 'pending' : 'inactive'
      current.passwordHash = null
      current.setupTokenHash = setup?.setupTokenHash ?? null
      current.setupExpiresAt = setup?.setupExpiresAt ?? null
      current.authVersion += 1
      current.accessHistory.push({ actorId: req.user._id, action, role: current.role, branchId: current.branchId })
      return current.save({ session })
    })
    res.json({ user: user.toPublic(), ...(setup && { setupToken: setup.token }) })
  } catch (error) { next(error) }
}

export async function finishSetup(req, res, next) {
  try {
    const { token, password } = z.object({
      token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
      password: z.string().min(10).refine(value => Buffer.byteLength(value) <= 72, 'Password is too long'),
    }).parse(req.body)
    const filter = { setupTokenHash: digest(token), setupExpiresAt: { $gt: new Date() }, status: 'pending',
      role: { $in: STAFF_ROLES } }
    const account = await User.findOne(filter, 'branchId farmId')
    if (!account || !await Branch.exists({ _id: account.branchId, farmId: account.farmId, status: 'active' })) {
      reject(400, 'This setup link is invalid or expired')
    }
    const passwordHash = await hashPassword(password)
    const activated = await User.findOneAndUpdate({ ...filter, _id: account._id }, {
      $set: { status: 'active', passwordHash, setupTokenHash: null, setupExpiresAt: null },
      $push: { accessHistory: { actorId: account._id, action: 'activated' } },
    })
    if (!activated) reject(400, 'This setup link is invalid or expired')
    res.json({ message: 'Password set. You can now sign in.' })
  } catch (error) { next(error) }
}
