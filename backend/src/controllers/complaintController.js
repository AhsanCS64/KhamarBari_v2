import { z } from 'zod'
import { Complaint } from '../models/Complaint.js'
import { scoped, reject, checkBranch } from './herdRecords.js'
import { objectId, pageQuery } from './recordFilters.js'
import { cropDate } from './cropRecords.js'

export const complaintStatuses = ['submitted', 'returned', 'forwarded', 'declined', 'resolved']
const categories = ['safety', 'pay', 'workplace', 'supervisor', 'other']
const attachmentInput = z.string().max(1400000).refine(value => {
  const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value)
  if (!match) return false
  const signature = Buffer.from(match[2].slice(0, 16), 'base64').toString('hex')
  return match[1] === 'png' ? signature.startsWith('89504e470d0a1a0a') : signature.startsWith('ffd8ff')
}, 'Choose a JPEG or PNG image under 1 MB')

function event(req, action, note) {
  return { action, note, actorId: req.user._id, actorName: req.user.name }
}

export function complaintScope(user) {
  const scope = scoped(user)
  if (user.role === 'owner') return scope
  const own = { submittedBy: user._id }
  if (user.role === 'supervisor') return { ...scope, $or: [own, { privateToOwner: false }] }
  if (user.role === 'manager') return { ...scope, $or: [own, { privateToOwner: false, status: { $in: ['forwarded', 'resolved'] } }] }
  return { ...scope, ...own }
}

export async function listComplaints(req, res, next) {
  try {
    const { page, branchId } = z.object({ page: pageQuery.default(1), branchId: objectId.optional() }).parse(req.query)
    const scope = complaintScope(req.user)
    if (!scope.branchId && branchId) scope.branchId = branchId
    const [complaints, total] = await Promise.all([
      Complaint.find(scope).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 20).limit(20).lean(),
      Complaint.countDocuments(scope),
    ])
    res.json({ complaints, total, page })
  } catch (error) { next(error) }
}

export async function createComplaint(req, res, next) {
  try {
    const { attachment, ...data } = z.object({
      branchId: objectId.optional(), category: z.enum(categories),
      incidentDate: z.string().date().refine(value => value <= cropDate(), 'Choose a date up to today'),
      description: z.string().trim().min(10).max(4000), attachment: attachmentInput.optional(),
    }).parse(req.body)
    if (req.user.role === 'owner' || req.user.role === 'admin') reject(403, 'Complaints are submitted by branch staff')
    const branchId = await checkBranch(data.branchId, req.user)
    const privateToOwner = data.category === 'supervisor' || req.user.role === 'supervisor'
    const complaint = await Complaint.create({
      ...data, branchId, farmId: req.farmId, submittedBy: req.user._id, submitterName: req.user.name,
      attachment, hasAttachment: Boolean(attachment), privateToOwner, status: 'submitted',
      history: [event(req, 'submitted')],
    })
    const { attachment: _attachment, ...summary } = complaint.toObject()
    res.status(201).json({ complaint: summary })
  } catch (error) { next(error) }
}

export function complaintActions(complaint, user) {
  const own = String(complaint.submittedBy) === String(user._id)
  if (own) return complaint.status === 'returned' ? { resubmit: 'submitted' } : {}
  if (complaint.status === 'submitted') {
    if (complaint.privateToOwner && user.role === 'owner') return { resolve: 'resolved', return: 'returned' }
    if (!complaint.privateToOwner && user.role === 'supervisor') {
      return { forward: 'forwarded', return: 'returned', decline: 'declined' }
    }
  }
  if (complaint.status === 'forwarded' && ['owner', 'manager'].includes(user.role)) return { resolve: 'resolved' }
  return {}
}

export async function changeComplaint(req, res, next) {
  try {
    const { action, note } = z.object({
      action: z.enum(['forward', 'return', 'decline', 'resolve', 'resubmit']),
      note: z.string().trim().max(4000).default(''),
    }).parse(req.body)
    if (action !== 'forward' && !note) reject(400, 'Include a note for this action')
    const filter = { ...complaintScope(req.user), _id: objectId.parse(req.params.id) }
    const complaint = await Complaint.findOne(filter).lean()
    if (!complaint) reject(404, 'Complaint not found')
    const status = complaintActions(complaint, req.user)[action]
    if (!status) reject(409, 'This action is unavailable for the current complaint')
    const updated = await Complaint.findOneAndUpdate({ ...filter, status: complaint.status }, {
      $set: { status }, $push: { history: event(req, action, note) },
    }, { new: true })
    if (!updated) reject(409, 'The complaint changed. Refresh and try again.')
    res.json({ complaint: updated })
  } catch (error) { next(error) }
}

export async function complaintAttachment(req, res, next) {
  try {
    const complaint = await Complaint.findOne({
      ...complaintScope(req.user), _id: objectId.parse(req.params.id),
    }).select('+attachment').lean()
    if (!complaint?.attachment) reject(404, 'Attachment not found')
    res.set('Cache-Control', 'no-store').json({ attachment: complaint.attachment })
  } catch (error) { next(error) }
}
