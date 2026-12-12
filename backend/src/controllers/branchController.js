import { z } from 'zod'
import { Branch } from '../models/Branch.js'
import { reject, scoped, writeRecord } from './herdRecords.js'
import { BuyerOrder } from '../models/BuyerOrder.js'
import { lockStock } from './productionStock.js'

const createSchema = z.object({
  name: z.string().min(2),
  location: z.string().min(2),
  managerName: z.string().min(2),
  managerContact: z.string().regex(/^01[3-9]\d{8}$/),
})

const updateSchema = z.object({
  name: z.string().min(2).optional(),
  location: z.string().min(2).optional(),
  managerName: z.string().min(2).optional(),
  managerContact: z.string().regex(/^01[3-9]\d{8}$/).optional(),
  status: z.enum(['active', 'archived']).optional(),
})

// GET /api/branches
export async function listBranches(req, res, next) {
  try {
    const { status } = req.query
    const filter = { farmId: req.user.farmId }
    if (status) filter.status = status
    
    const assigned = scoped(req.user).branchId
    if (assigned) filter._id = assigned
    const query = Branch.find(filter).sort({ createdAt: 1 })
    const branches = await (assigned ? query.select('name location status') : query)
    res.json({ branches })
  } catch (err) {
    next(err)
  }
}

// GET /api/branches/:id
export async function getBranch(req, res, next) {
  try {
    const { branchId } = scoped(req.user)
    if (branchId && String(branchId) !== req.params.id) return res.status(404).json({ error: 'Branch not found' })
    const query = Branch.findOne({ _id: req.params.id, farmId: req.user.farmId })
    const branch = await (branchId ? query.select('name location status') : query)
    if (!branch) return res.status(404).json({ error: 'Branch not found' })
    res.json({ branch })
  } catch (err) {
    next(err)
  }
}

// POST /api/branches
export async function createBranch(req, res, next) {
  try {
    const data = createSchema.parse(req.body)
    const branch = await Branch.create({
      farmId: req.user.farmId,
      ...data,
    })
    res.status(201).json({ branch })
  } catch (err) {
    next(err)
  }
}

async function saveBranch(req, data) {
  const scope = { _id: req.params.id, farmId: req.farmId }
  const options = { new: true, runValidators: true }
  if (data.status !== 'archived') return Branch.findOneAndUpdate(scope, data, options)
  return writeRecord(async session => {
    await lockStock(req.farmId, session)
    const open = await BuyerOrder.exists({
      farmId: req.farmId, branchId: req.params.id, status: { $in: ['confirmed', 'in_production', 'ready'] },
    }).session(session)
    if (open) reject(409, 'Complete or cancel active buyer orders before archiving this branch')
    return Branch.findOneAndUpdate(scope, data, { ...options, session })
  })
}

// PATCH /api/branches/:id
export async function updateBranch(req, res, next) {
  try {
    const data = updateSchema.parse(req.body)
    const branch = await saveBranch(req, data)
    if (!branch) return res.status(404).json({ error: 'Branch not found' })
    res.json({ branch })
  } catch (err) {
    next(err)
  }
}

// DELETE /api/branches/:id
export async function archiveBranch(req, res, next) {
  try {
    const branch = await saveBranch(req, { status: 'archived' })
    if (!branch) return res.status(404).json({ error: 'Branch not found' })
    res.json({ branch, message: 'Branch archived successfully' })
  } catch (err) {
    next(err)
  }
}