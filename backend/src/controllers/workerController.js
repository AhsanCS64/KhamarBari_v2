import { z } from 'zod'
import { checkBranch, reject, scoped, writeRecord } from './herdRecords.js'
import { Worker } from '../models/Worker.js'
import { WorkerAttendance } from '../models/WorkerAttendance.js'
import { WorkerPayment } from '../models/WorkerPayment.js'

const createSchema = z.object({
  name: z.string().min(2),
  contact: z.string().regex(/^01[3-9]\d{8}$/),
  nid: z.string().optional(),
  role: z.string().min(1),
  joiningDate: z.string().min(1),
  salary: z.coerce.number().nonnegative().optional(),
  status: z.enum(['active', 'on_leave', 'inactive']).optional(),
  address: z.string().optional(),
  notes: z.string().optional(),
  branchId: z.string().optional().nullable(),
})

export async function listWorkers(req, res, next) {
  try {
    const { branchId, role, status } = req.query
    const filter = scoped(req.user)
    if (!filter.branchId && branchId) filter.branchId = branchId

    if (role) filter.role = role
    if (status) filter.status = status

    const workers = await Worker.find(filter).sort({ name: 1 })
    res.json({ workers })
  } catch (err) { next(err) }
}

export async function createWorker(req, res, next) {
  try {
    const data = createSchema.parse(req.body)
    data.branchId = await checkBranch(data.branchId, req.user)
    const worker = await Worker.create({ farmId: req.user.farmId, ...data })
    res.status(201).json({ worker })
  } catch (err) { next(err) }
}

export async function updateWorker(req, res, next) {
  try {
    const data = createSchema.partial().parse(req.body)
    if (data.branchId !== undefined) data.branchId = await checkBranch(data.branchId, req.user)
    const worker = await Worker.findOneAndUpdate(
      { _id: req.params.id, ...scoped(req.user) },
      data,
      { new: true, runValidators: true }
    )
    if (!worker) return res.status(404).json({ error: 'Worker not found' })
    res.json({ worker })
  } catch (err) { next(err) }
}

export async function deleteWorker(req, res, next) {
  try {
    await writeRecord(async session => {
      const scope = scoped(req.user)
      const worker = await Worker.findOne({ _id: req.params.id, ...scope }).session(session)
      if (!worker) reject(404, 'Worker not found')
      const records = { farmId: scope.farmId, workerId: worker._id }
      if (scope.branchId) {
        const otherBranch = { ...records, branchId: { $ne: scope.branchId } }
        if (await WorkerAttendance.exists(otherBranch).session(session) || await WorkerPayment.exists(otherBranch).session(session)) {
          reject(409, 'Ask the owner to manage this worker’s existing records')
        }
      }
      await WorkerAttendance.deleteMany({ ...records, ...scope }).session(session)
      await WorkerPayment.deleteMany({ ...records, ...scope }).session(session)
      await worker.deleteOne({ session })
    })
    res.json({ message: 'Worker deleted' })
  } catch (err) { next(err) }
}