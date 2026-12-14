import { z } from 'zod'
import { ProductionSubmission } from '../models/ProductionSubmission.js'
import { Animal } from '../models/Animal.js'
import { Enclosure } from '../models/Enclosure.js'
import { checkBranch, reject, scoped, writeRecord } from './herdRecords.js'
import { productionInput, writeProduction } from './productionController.js'
import { PRODUCTION_UNITS } from './productionRules.js'
import { cropDate } from './cropRecords.js'
import { objectId } from './recordFilters.js'

export const productionReviewRoles = ['owner', 'admin', 'manager', 'production_manager']

export async function submitProduction(req, res, next) {
  try {
    const data = productionInput.parse(req.body)
    if (data.date > cropDate() || data.unit !== PRODUCTION_UNITS[data.type] || (!data.enclosureId && !data.animalId)) {
      reject(400, 'Choose a valid production date, unit and source')
    }
    const scope = scoped(req.user)
    const branchId = await checkBranch(data.branchId, req.user)
    if ((data.animalId && !await Animal.exists({ ...scope, _id: data.animalId, status: 'active' })) ||
        (data.enclosureId && !await Enclosure.exists({ ...scope, _id: data.enclosureId }))) {
      reject(404, 'Choose an active production source in your branch')
    }
    const submission = await ProductionSubmission.create({
      ...scope, branchId, submittedBy: req.user._id, submitterName: req.user.name,
      payload: { ...data, branchId: String(branchId), recorder: req.user.name },
    })
    res.status(201).json({ submission })
  } catch (error) { next(error) }
}

export function submissionScope(user, scope = scoped(user)) {
  return user.role === 'supervisor' ? { ...scope, submittedBy: user._id } : { ...scope, status: 'pending' }
}

export async function listSubmissions(req, res, next) {
  try {
    const filter = submissionScope(req.user)
    const branchId = objectId.optional().parse(req.query.branchId)
    const submissionId = objectId.optional().parse(req.query.submissionId)
    if (!filter.branchId && branchId) filter.branchId = branchId
    if (submissionId) filter._id = submissionId
    const submissions = await ProductionSubmission.find(filter).sort({ createdAt: -1, _id: -1 }).limit(100).lean()
    res.json({ submissions })
  } catch (error) { next(error) }
}

export async function reviewSubmission(req, res, next) {
  try {
    const { action, note } = z.object({
      action: z.enum(['approve', 'return']), note: z.string().trim().max(1500).default(''),
    }).parse(req.body)
    if (action === 'return' && !note) reject(400, 'Include the reason for returning this submission')
    const id = objectId.parse(req.params.id)
    const submission = await writeRecord(async session => {
      const row = await ProductionSubmission.findOne({ ...scoped(req.user), _id: id }).session(session)
      if (!row) reject(404, 'Production submission not found')
      if (row.status !== 'pending') reject(409, 'This submission has already been reviewed')
      if (String(row.submittedBy) === String(req.user._id)) reject(403, 'A second person must approve this submission')
      if (action === 'approve') {
        const production = await writeProduction({ user: req.user, body: row.payload }, 'create', null, session)
        row.productionId = production._id
      }
      row.status = action === 'approve' ? 'approved' : 'returned'
      row.set({ reviewedBy: req.user._id, reviewNote: note, reviewedOn: new Date() })
      return row.save({ session })
    })
    res.json({ submission })
  } catch (error) { next(error) }
}
