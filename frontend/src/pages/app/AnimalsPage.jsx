import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import AnimalRegister from '@/components/animals/AnimalRegister'
import AnimalPortrait from '@/components/animals/AnimalPortrait'
import { animalLabel } from '@/components/animals/animalLabels'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { checkDate, occupancyPercent, filterHabitats, needsAttention } from '@/lib/habitats'
import { farmDate } from '@/lib/farmDates'
import enclosureRoomImg from '@/assets/enclosure-room.webp'
import enclosureLineImg from '@/assets/enclosure-line.webp'
import enclosurePondImg from '@/assets/enclosure-pond.webp'
import './AnimalsPage.css'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Beef, Warehouse, Waves, Rows3, Plus, Tag, RefreshCw, LayoutGrid, List,
  ChevronRight, X, Bird, Fish, Rabbit, HeartPulse, Search,
  CalendarDays, Users, MapPin, Trash2, AlertTriangle, TrendingUp, GitBranch,
  Boxes, Check, Minus,
} from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import { listBranches } from '@/services/branchService'
import { createEnclosure, deleteEnclosure, listEnclosures, updateEnclosure } from '@/services/enclosuresService'
import SproutLoader from '@/components/common/SproutLoader'
import AddAnimalModal from '@/components/animals/AddAnimalModal'
import AnimalSearch from '@/components/animals/AnimalSearch'
import ProductionDialog from '@/components/production/ProductionDialog'

/* ────────────────────────────────────────────────────────────
   Domain model / constants
──────────────────────────────────────────────────────────── */
const HABITAT_ART = {
  room: enclosureRoomImg,
  line: enclosureLineImg,
  pond: enclosurePondImg,
}
const habitatArt = type => HABITAT_ART[type] || enclosureRoomImg

const ENCLOSURE_TYPES = [
  {
    id: 'room',
    icon: Warehouse,
    label: 'Room',
    hint: 'Housing for poultry, rabbits, etc.',
    sizeLabel: 'Floor area',
    sizeUnit: 'm²',
    capacityLabel: 'Max headcount',
    accent: '#1a6646',
  },
  {
    id: 'line',
    icon: Rows3,
    label: 'Line',
    hint: 'Tether/stanchion line for cattle, goats, sheep',
    sizeLabel: 'Line length',
    sizeUnit: 'm',
    capacityLabel: 'Seats on line',
    accent: '#9a5b1d',
  },
  {
    id: 'pond',
    icon: Waves,
    label: 'Pond',
    hint: 'Water body for fish, shrimp, ducks',
    sizeLabel: 'Surface area',
    sizeUnit: 'm²',
    capacityLabel: 'Stocking density (max)',
    accent: '#17657a',
  },
]

function enclosureType(id) {
  return ENCLOSURE_TYPES.find(type => type.id === id) || {
    id, icon: Warehouse, label: id || 'Enclosure', sizeUnit: 'm²', capacityLabel: 'Max headcount',
    accent: '#1a6646',
  }
}

const SPECIES = [
  { id: 'chicken',  label: 'Chicken',      icon: Bird,    enclosure: 'room', defaultBreed: 'Broiler / Layer' },
  { id: 'cow',      label: 'Cow',          icon: Beef,    enclosure: 'line', defaultBreed: 'Holstein Friesian' },
  { id: 'goat',     label: 'Goat',         icon: Beef,    enclosure: 'line', defaultBreed: 'Black Bengal' },
  { id: 'sheep',    label: 'Sheep',        icon: Beef,    enclosure: 'line', defaultBreed: 'Garole' },
  { id: 'fish',     label: 'Fish',         icon: Fish,    enclosure: 'pond', defaultBreed: 'Tilapia / Rohu' },
  { id: 'shrimp',   label: 'Shrimp',       icon: Fish,    enclosure: 'pond', defaultBreed: 'Bagda' },
  { id: 'rabbit',   label: 'Rabbit',       icon: Rabbit,  enclosure: 'room', defaultBreed: 'New Zealand' },
  { id: 'duck',     label: 'Duck',         icon: Bird,    enclosure: 'pond', also: 'room', defaultBreed: 'Khaki Campbell' },
  { id: 'buffalo',  label: 'Buffalo',      icon: Beef,    enclosure: 'line', defaultBreed: 'River buffalo' },
  { id: 'goose',    label: 'Goose',        icon: Bird,    enclosure: 'room', also: 'pond', defaultBreed: 'Domestic goose' },
  { id: 'turkey',   label: 'Turkey',       icon: Bird,    enclosure: 'room' },
  { id: 'quail',    label: 'Quail',        icon: Bird,    enclosure: 'room', defaultBreed: 'Japanese quail' },
  { id: 'pigeon',   label: 'Pigeon',       icon: Bird,    enclosure: 'room' },
  { id: 'pig',      label: 'Pig',          icon: Beef,    enclosure: 'room' },
  { id: 'tilapia',  label: 'Tilapia',      icon: Fish,    enclosure: 'pond' },
  { id: 'carp',     label: 'Carp',         icon: Fish,    enclosure: 'pond', defaultBreed: 'Rohu / Catla' },
  { id: 'catfish',  label: 'Catfish',      icon: Fish,    enclosure: 'pond', defaultBreed: 'Pangas / Shing' },
  { id: 'prawn',    label: 'Prawn',        icon: Fish,    enclosure: 'pond', defaultBreed: 'Golda' },
  { id: 'crab',     label: 'Crab',         icon: Fish,    enclosure: 'pond', defaultBreed: 'Mud crab' },
]

const speciesFor = type => SPECIES.filter(species => species.enclosure === type || species.also === type)

const HEALTH_STATES = [
  { id: 'healthy',   label: 'Healthy',   color: '#0f7350' },
  { id: 'watch',     label: 'Watch',     color: '#9c5a12' },
  { id: 'treatment', label: 'Treatment', color: '#a82c22' },
  { id: 'quarantine',label: 'Quarantine',color: '#1b5f78' },
]

/* ────────────────────────────────────────────────────────────
   Small UI atoms
──────────────────────────────────────────────────────────── */
const Chip = ({ children, color, soft, icon: Icon, className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${className}`}
    style={{
      color: soft ? color : '#fff',
      background: soft ? `color-mix(in srgb, ${color} 11%, rgba(255,255,255,0.92))` : color,
      border: soft ? `1px solid color-mix(in srgb, ${color} 26%, transparent)` : undefined,
    }}
  >
    {Icon && <Icon size={12} />}
    {children}
  </span>
)

function Stat({ icon: Icon, label, value, detail, onClick, alert, tone = 'emerald', meter }) {
  return (
    <button className="animal-stat" data-tone={tone} data-alert={alert || undefined} onClick={onClick}>
      <div className="animal-stat-top">
        <span className="animal-stat-icon" aria-hidden="true">
          <Icon size={18} strokeWidth={1.85} />
        </span>
        {alert && <i className="animal-stat-pulse" aria-hidden="true" />}
      </div>
      <span className="animal-stat-label">{label}</span>
      <strong>{value}</strong>
      {typeof meter === 'number' && (
        <div className="animal-stat-meter" aria-hidden="true">
          <i style={{ width: `${Math.min(100, Math.max(0, meter))}%` }} />
        </div>
      )}
      <small>{detail} <ChevronRight size={14} /></small>
    </button>
  )
}

const OccupancyBar = ({ occupied, capacity, tagged = 0 }) => {
  const pct = occupancyPercent({ occupied, capacity })
  const taggedPct = capacity > 0 ? Math.min(pct, Math.round((Math.min(tagged, occupied) / capacity) * 1000) / 10) : 0
  const level = pct >= 100 ? 'full' : pct >= 80 ? 'high' : 'normal'
  return (
    <div className="habitat-mini-meter-wrap" data-level={level}>
      <div className="habitat-meter compact" aria-hidden="true">
        <span className="habitat-meter-occupied" style={{ width: `${pct}%` }} />
        {taggedPct > 0 && <span className="habitat-meter-tagged" style={{ width: `${taggedPct}%` }} />}
      </div>
      <span className="w-10 text-right text-[11px] font-bold tabular-nums text-slate-soft">
        {Math.round(pct)}%
      </span>
    </div>
  )
}

/* ────────────────────────────────────────────────────────────
   Artistic Enclosure Card
──────────────────────────────────────────────────────────── */
export function EnclosureCard({ enc, branchName, onOpen, onAdd, onRecord, index = 0 }) {
  const { t, i18n } = useTranslation()
  const a = (key, options) => t('animalsPage.' + key, options)
  const type = enclosureType(enc.type)
  const TypeIcon = type.icon
  const locale = i18n.language
  const number = value => Number(value).toLocaleString(locale)
  const tagged = enc.taggedCount || 0
  const free = enc.capacity - enc.occupied
  const checked = checkDate(enc)
  const percent = occupancyPercent(enc)
  const taggedPercent = enc.capacity > 0
    ? Math.min(percent, Math.round((Math.min(tagged, enc.occupied) / enc.capacity) * 1000) / 10)
    : 0
  const level = free <= 0 ? 'full' : percent >= 80 ? 'high' : 'normal'
  const alerts = [
    enc.sickCount > 0 && a(enc.type === 'pond' ? 'affectedBadge' : 'sickBadge', { count: number(enc.sickCount) }),
    enc.flaggedCount > 0 && number(enc.flaggedCount) + ' ' + a('flagged'),
  ].filter(Boolean)
  const location = [branchName, enc.barnId && enc.barnId !== '—' ? enc.barnId : ''].filter(Boolean).join(' · ')

  return (
    <article
      className="habitat-card"
      data-type={type.id}
      data-alert={alerts.length > 0 || needsAttention(enc) ? 'true' : undefined}
      style={{ '--enter-delay': `${Math.min(index, 10) * 45}ms` }}
      aria-label={enc.name}
    >
      <div className="habitat-art">
        <img
          src={habitatArt(type.id)}
          alt=""
          loading="lazy"
          decoding="async"
        />
        <div className="habitat-art-scrim" aria-hidden="true" />
        <div className="habitat-art-badges">
          <span className="habitat-type-pill">
            <TypeIcon size={13} aria-hidden="true" />
            {animalLabel(t, 'type', type.id)} · {number(enc.size)} {type.sizeUnit}
          </span>
          {enc.occupied || needsAttention(enc) ? (
            <HealthChip row={enc} floating />
          ) : (
            <span className="habitat-empty-pill">{a('empty')}</span>
          )}
        </div>
      </div>

      <div className="habitat-medallion-row">
        <div className="habitat-medallion">
          <AnimalPortrait animal={{ species: enc.speciesId, tag: enc.name }} decorative />
        </div>
        <div className="habitat-species-tag">
          <strong>{animalLabel(t, 'species', enc.speciesId)}</strong>
          {enc.ageDays > 0 && <small>{a('ageInDays', { n: number(enc.ageDays) })}</small>}
        </div>
      </div>

      <div className="habitat-body">
        <div className="habitat-title-block">
          <h3>{enc.name}</h3>
          {(location || enc.speciesNote) && (
            <p className="habitat-meta-line">
              {location && (
                <span className="habitat-location">
                  <MapPin size={13} aria-hidden="true" />
                  {location}
                </span>
              )}
              {enc.speciesNote && <span className="habitat-breed">{enc.speciesNote}</span>}
            </p>
          )}
        </div>

        {alerts.length > 0 && (
          <p className="habitat-alert">
            <AlertTriangle size={14} aria-hidden="true" />
            <span>{alerts.join(' · ')}</span>
          </p>
        )}

        <div className="habitat-capacity" data-level={level}>
          <div className="habitat-pair">
            <span aria-label={a('occupancy')} className="habitat-count">
              <b>{number(enc.occupied)}</b>
              <span className="habitat-cap-slash">/ {number(enc.capacity)}</span>
            </span>
            <span className="habitat-free-pill">
              {free <= 0 ? a('full') : a('availableSpaces', { n: number(free) })}
            </span>
          </div>
          <div className="habitat-meter" aria-hidden="true">
            <span className="habitat-meter-occupied" style={{ width: `${percent}%` }} />
            {taggedPercent > 0 && <span className="habitat-meter-tagged" style={{ width: `${taggedPercent}%` }} />}
          </div>
          <div className="habitat-pair habitat-meter-foot">
            <span className="habitat-tag-meta">
              <Tag size={12} aria-hidden="true" />
              {number(tagged)} {a('tagged')}
              {enc.occupied > tagged && (
                <span className="habitat-untagged"> · {a('missingTags', { n: number(enc.occupied - tagged) })}</span>
              )}
            </span>
            <strong>{number(Math.round(percent))}%</strong>
          </div>
        </div>

        <p className="habitat-check">
          <CalendarDays size={13} aria-hidden="true" />
          {checked
            ? `${a('checkedPrefix')} · ${new Date(checked).toLocaleDateString(locale, { dateStyle: 'medium', timeZone: 'UTC' })}`
            : a('unchecked')}
        </p>
      </div>

      <footer>
        <button className="habitat-open" onClick={() => onOpen(enc)}>
          <span>{a('manage')}</span>
          <ChevronRight size={15} aria-hidden="true" />
        </button>
        {onAdd && tagged < enc.capacity && (
          <button className="habitat-secondary" onClick={() => onAdd(enc)}>
            <Plus size={15} aria-hidden="true" />
            <span>{a('addAnimal')}</span>
          </button>
        )}
        {onRecord && (
          <button
            className="habitat-icon-action"
            title={t('overview.actions.production')}
            aria-label={t('overview.actions.production')}
            onClick={() => onRecord(enc)}
          >
            <TrendingUp size={17} aria-hidden="true" />
          </button>
        )}
      </footer>
    </article>
  )
}

/* ────────────────────────────────────────────────────────────
   Create enclosure modal
──────────────────────────────────────────────────────────── */
function CreateEnclosureModal({ open, onClose, onCreate, branches, selectedBranchId, error }) {
  const [type, setType] = useState('room')
  const [speciesId, setSpeciesId] = useState('chicken')
  const [branchId, setBranchId] = useState('')
  const [name, setName] = useState('')
  const [barnId, setBarnId] = useState('')
  const [speciesNote, setSpeciesNote] = useState('')
  const [size, setSize] = useState('')
  const [capacity, setCapacity] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setBranchId(selectedBranchId !== 'all' ? selectedBranchId : (branches[0]?.id || ''))
  }, [open, selectedBranchId, branches])

  if (!open) return null
  const cfg = ENCLOSURE_TYPES.find((t) => t.id === type)
  const allowedSpecies = speciesFor(type)

  const valid = branchId && name.trim() && Number(size) > 0 && Number.isInteger(Number(capacity)) && Number(capacity) > 0 && speciesId

  const submit = async () => {
    if (!valid || saving) return
    setSaving(true)
    await onCreate({
      branchId,
      type,
      name,
      barnId: barnId || '—',
      speciesId,
      speciesNote: speciesNote || SPECIES.find((s) => s.id === speciesId)?.defaultBreed || '',
      size: Number(size),
      capacity: Number(capacity),
      occupied: 0,
      sickCount: 0,
      health: 'healthy',
      lastCheck: '',
      notes,
      ageDays: 0,
    })
    setSaving(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d261c]/55 p-4 backdrop-blur-sm">
      <div className="habitat-modal w-full max-w-xl overflow-hidden rounded-[22px] bg-white shadow-2xl">
        <div className="habitat-modal-head">
          <img src={habitatArt(type)} alt="" className="habitat-modal-head-art" />
          <div className="habitat-modal-head-scrim" aria-hidden="true" />
          <div className="relative z-10 flex items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#f0f9d4] backdrop-blur-sm">
                <cfg.icon size={12} /> {cfg.label}
              </span>
              <h2 className="mt-2 font-serif text-xl font-medium text-white">New Enclosure</h2>
              <p className="mt-0.5 text-xs text-white/80">Define a habitat, its size, and the species it houses.</p>
            </div>
            <button onClick={onClose} disabled={saving} aria-label="Close" className="rounded-xl bg-black/25 p-2 text-white/85 backdrop-blur-sm transition hover:bg-black/40 hover:text-white">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="max-h-[65vh] space-y-4 overflow-y-auto bg-[#fbfcf9] p-5">
          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
          {/* Visual Type Selector */}
          <div>
            <label className="mb-2 block text-[10.5px] font-bold uppercase tracking-wider text-slate-soft">
              Enclosure type
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {ENCLOSURE_TYPES.map((item) => {
                const Icon = item.icon
                const active = type === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setType(item.id)
                      const options = speciesFor(item.id)
                      if (!options.some(species => species.id === speciesId)) {
                        setSpeciesId(options[0].id)
                        setSpeciesNote('')
                      }
                    }}
                    className="habitat-type-choice"
                    data-active={active || undefined}
                    style={{ '--choice-accent': item.accent }}
                  >
                    <div className="habitat-type-choice-art">
                      <img src={habitatArt(item.id)} alt="" />
                      {active && (
                        <span className="habitat-type-check" aria-hidden="true">
                          <Check size={12} strokeWidth={3} />
                        </span>
                      )}
                    </div>
                    <span className="habitat-type-choice-label">
                      <Icon size={14} />
                      {item.label}
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="mt-2 text-[11.5px] text-slate-soft">{cfg.hint}</p>
          </div>

          <div>
            <label className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-wider text-slate-soft">Branch</label>
            <select value={branchId} onChange={(event) => setBranchId(event.target.value)} className={fieldClass} required>
              {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
          </div>

          {/* Name + Barn */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-wider text-slate-soft">
                Name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`e.g. ${type === 'room' ? 'Broiler House A' : type === 'line' ? 'Dairy Line 1' : 'North Pond'}`}
                className={fieldClass}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-wider text-slate-soft">
                Location / Barn
              </label>
              <input
                value={barnId}
                onChange={(e) => setBarnId(e.target.value)}
                placeholder="Barn 1 / Field 2"
                className={fieldClass}
              />
            </div>
          </div>

          {/* Species */}
          <div>
            <label className="mb-2 block text-[10.5px] font-bold uppercase tracking-wider text-slate-soft">
              Species
            </label>
            <div className="flex flex-wrap gap-1.5">
              {allowedSpecies.map((s) => {
                const active = speciesId === s.id
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => { if (speciesId !== s.id) setSpeciesNote(''); setSpeciesId(s.id) }}
                    className="habitat-species-chip"
                    data-active={active || undefined}
                  >
                    <AnimalPortrait animal={{ species: s.id, tag: '' }} className="habitat-chip-portrait" decorative />
                    <span>{s.label}</span>
                  </button>
                )
              })}
            </div>
            <input
              value={speciesNote}
              onChange={(e) => setSpeciesNote(e.target.value)}
              placeholder={SPECIES.find((s) => s.id === speciesId)?.defaultBreed || 'Breed / strain note'}
              className={`${fieldClass} mt-2.5`}
            />
          </div>

          {/* Size + Capacity */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-wider text-slate-soft">
                {cfg.sizeLabel} ({cfg.sizeUnit})
              </label>
              <input
                type="number"
                min="0.01"
                value={size}
                onChange={(e) => setSize(e.target.value)}
                placeholder={type === 'line' ? '60' : type === 'pond' ? '900' : '240'}
                className={`${fieldClass} tabular-nums`}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-wider text-slate-soft">
                {cfg.capacityLabel}
              </label>
              <input
                type="number"
                min="1"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                placeholder={type === 'line' ? '40' : '5000'}
                className={`${fieldClass} tabular-nums`}
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-wider text-slate-soft">
              Notes
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Ventilation, water source, feed schedule…"
              className={`${fieldClass} resize-none`}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-forest-100 bg-white px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-[13px] font-semibold text-slate-soft transition hover:bg-sage/60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!valid || saving}
            className="rounded-xl bg-gradient-to-br from-[#1b5a3f] to-[#103726] px-4 py-2 text-[13px] font-semibold text-white shadow-md transition hover:brightness-110 disabled:opacity-40"
          >
            Create enclosure
          </button>
        </div>
      </div>
    </div>
  )
}

function ManageEnclosureModal({ enclosure, branches, onClose, onSave, onDelete, onAddAnimal, onRecord, error }) {
  const { t } = useTranslation()
  const [form, setForm] = useState(() => ({ ...enclosure }))
  const [rosterOpen, setRosterOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const type = enclosureType(enclosure.type)
  const speciesOptions = speciesFor(enclosure.type)
  const occupied = Number(form.occupied)
  const capacity = Number(form.capacity)
  const sickCount = Number(form.sickCount || 0)
  const valid = form.name?.trim() && Number(form.size) > 0 && capacity > 0
    && Number.isInteger(occupied) && occupied >= (enclosure.taggedCount || 0) && occupied <= capacity
    && Number.isInteger(sickCount) && sickCount >= 0 && sickCount <= occupied

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  const save = async event => {
    event.preventDefault()
    if (!valid || !onSave || saving) return
    setSaving(true)
    await onSave({
      ...form,
      expectedUpdatedAt: enclosure.updatedAt,
      name: form.name.trim(),
      size: Number(form.size),
      capacity,
      occupied,
      sickCount,
      lastCheck: checkDate(form),
    })
    setSaving(false)
  }

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, saving])

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d261c]/55 p-3 backdrop-blur-sm sm:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose()
      }}
    >
      <motion.form
        onSubmit={save}
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="manage-enclosure-title"
        className="w-full max-w-xl overflow-hidden rounded-[22px] border border-forest-100/80 bg-white shadow-2xl"
      >
        <div className="habitat-modal-head manage">
          <img src={habitatArt(type.id)} alt="" className="habitat-modal-head-art" />
          <div className="habitat-modal-head-scrim" aria-hidden="true" />
          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="habitat-modal-medallion">
                <AnimalPortrait animal={{ species: form.speciesId, tag: form.name }} decorative />
              </div>
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#eff9cf] backdrop-blur-sm">
                  <type.icon size={12} /> {type.label} management
                </span>
                <h2 id="manage-enclosure-title" className="mt-1.5 truncate font-serif text-xl font-medium text-white">{enclosure.name}</h2>
                <p className="mt-0.5 text-xs text-white/80">Update capacity, stock, health and habitat details.</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {onAddAnimal && (
                <button type="button" disabled={saving} onClick={onAddAnimal} className="rounded-xl bg-[#e7f8a4] px-3 py-2 text-xs font-bold text-[#14331d] shadow-md transition hover:bg-[#f2fdbe]">
                  Add animals
                </button>
              )}
              <button type="button" disabled={saving} onClick={onClose} aria-label="Close enclosure management" className="rounded-xl bg-black/25 p-2 text-white/85 backdrop-blur-sm transition hover:bg-black/40 hover:text-white">
                <X size={17} />
              </button>
            </div>
          </div>
          <div className="relative z-10 mt-5 grid grid-cols-[1fr_auto] items-end gap-3">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-white/85">
                <span>Current occupancy</span>
                <span className="font-bold text-white">{Number.isFinite(occupied) && capacity > 0 ? Math.round((occupied / capacity) * 100) : 0}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/20">
                <motion.div className="h-full rounded-full bg-[#dff59d]" animate={{ width: `${Math.min(capacity > 0 ? (occupied / capacity) * 100 : 0, 100)}%` }} transition={{ duration: 0.35 }} />
              </div>
            </div>
            <span className="text-right text-xs font-semibold text-white/90">{Number.isFinite(occupied) ? occupied.toLocaleString() : 0} / {capacity > 0 ? capacity.toLocaleString() : 0}</span>
          </div>
        </div>

        <div className="max-h-[62vh] space-y-4 overflow-y-auto bg-[#fbfcf9] p-5 sm:p-6">
          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
          {onRecord && (
            <button type="button" disabled={saving} onClick={onRecord} className="inline-flex items-center gap-2 rounded-xl bg-forest-800 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-forest-700">
              <TrendingUp size={14} />
              {t('overview.actions.production')}
            </button>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Enclosure name">
              <input value={form.name} onChange={(event) => update('name', event.target.value)} className={fieldClass} required />
            </Field>
            <Field label="Location / barn">
              <input value={form.barnId || ''} onChange={(event) => update('barnId', event.target.value)} placeholder="Barn 1 / Field 2" className={fieldClass} />
            </Field>
            <Field label="Species">
              <select value={form.speciesId} onChange={(event) => update('speciesId', event.target.value)} className={fieldClass}>
                {!speciesOptions.some(species => species.id === form.speciesId) && <option value={form.speciesId}>{form.speciesId}</option>}
                {speciesOptions.map((species) => <option key={species.id} value={species.id}>{species.label}</option>)}
              </select>
            </Field>
            <Field label="Branch">
              <select value={form.branchId || ''} onChange={(event) => update('branchId', event.target.value)} className={fieldClass} required>
                {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </select>
            </Field>
            <Field label="Breed / strain">
              <input value={form.speciesNote || ''} onChange={(event) => update('speciesNote', event.target.value)} placeholder="Breed or strain" className={fieldClass} />
            </Field>
            <Field label={`Size (${type.sizeUnit})`}>
              <input type="number" min="0.01" step="any" value={form.size} onChange={(event) => update('size', event.target.value)} className={fieldClass} required />
            </Field>
            <Field label={type.capacityLabel}>
              <input type="number" min="1" step="1" value={form.capacity} onChange={(event) => update('capacity', event.target.value)} className={fieldClass} required />
            </Field>
          </div>

          <section className="rounded-2xl border border-forest-100 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-ink">Manage occupancy</h3>
                <p className="mt-0.5 text-[11px] text-slate-soft">Headcount cannot exceed enclosure capacity.</p>
              </div>
              <Users size={17} className="text-emerald-700" />
            </div>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Remove one animal" onClick={() => update('occupied', Math.max(0, occupied - 1))} disabled={!Number.isFinite(occupied) || occupied <= 0} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-forest-100 bg-[#f6faf3] text-slate-mid transition hover:border-emerald-400 hover:text-emerald-800 disabled:opacity-40">
                <Minus size={16} />
              </button>
              <input type="number" min="0" max={capacity || undefined} step="1" value={form.occupied} onChange={(event) => update('occupied', event.target.value)} aria-label="Current animal count" className={`${fieldClass} h-10 text-center text-base font-bold tabular-nums`} required />
              <button type="button" aria-label="Add one animal" onClick={() => update('occupied', Math.min(capacity, occupied + 1))} disabled={!Number.isFinite(occupied) || occupied >= capacity} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-forest-100 bg-[#f6faf3] text-slate-mid transition hover:border-emerald-400 hover:text-emerald-800 disabled:opacity-40">
                <Plus size={16} />
              </button>
              <span className="ml-1 shrink-0 text-xs text-slate-soft">head</span>
            </div>
            {enclosure.taggedCount > 0 && <p className="mt-2 text-xs text-emerald-800">{t('animalsPage.minimum', { n: enclosure.taggedCount })}</p>}
            <details className="mt-3 text-sm" onToggle={event => setRosterOpen(event.currentTarget.open)}>
              <summary className="cursor-pointer font-semibold text-emerald-800 hover:underline">{t('animalPicker.roster')}</summary>
              {rosterOpen && <div className="mt-2"><AnimalSearch enclosureId={enclosure.id} /></div>}
            </details>
            {occupied > capacity && <p className="mt-2 text-xs font-medium text-alert-600">Headcount is above capacity. Lower it or increase capacity to save.</p>}
          </section>

          <section className="rounded-2xl border border-amber-200/80 bg-[#fffaf0] p-4">
            <div className="mb-2 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-ink">{t(type.id === 'pond' ? 'animalsPage.affectedEstimate' : 'animalsPage.sickCount')}</h3>
                <p className="mt-0.5 text-[11px] text-slate-soft">{t(type.id === 'pond' ? 'animalsPage.affectedEstimateHint' : 'animalsPage.sickCountHint')}</p>
              </div>
              <HeartPulse size={17} className="text-amber-700" />
            </div>
            <input type="number" min="0" max={occupied} step="1" value={form.sickCount ?? 0} onChange={(event) => update('sickCount', event.target.value)} aria-label={t(type.id === 'pond' ? 'animalsPage.affectedEstimate' : 'animalsPage.sickCount')} className={`${fieldClass} h-11 text-center text-lg font-bold tabular-nums`} required />
            {sickCount > occupied && <p className="mt-2 text-xs font-medium text-alert-600">{t('animalsPage.affectedWithinOccupancy')}</p>}
          </section>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('animalsPage.checkedPrefix')}>
              <input type="date" value={checkDate(form)} max={farmDate()} onChange={event => update('lastCheck', event.target.value)} className={fieldClass} />
            </Field>
            <Field label={t('animalsPage.tableHealth')}>
              <select value={form.health} onChange={(event) => update('health', event.target.value)} className={fieldClass}>
                {HEALTH_STATES.map((state) => <option key={state.id} value={state.id}>{state.label}</option>)}
              </select>
            </Field>
            <Field label="Notes">
              <input value={form.notes || ''} onChange={(event) => update('notes', event.target.value)} placeholder="Care, feed or environment notes" className={fieldClass} />
            </Field>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-forest-100 bg-white px-5 py-3.5 sm:px-6">
          {onDelete && (
            <button type="button" disabled={saving} onClick={async () => {
              if (window.confirm(`Delete ${enclosure.name}? This cannot be undone.`)) {
                setSaving(true)
                await onDelete(enclosure.id)
                setSaving(false)
              }
            }} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-alert-600 transition hover:bg-alert-50">
              <Trash2 size={14} /> Delete enclosure
            </button>
          )}
          <div className="ml-auto flex items-center gap-2">
            <button type="button" disabled={saving} onClick={onClose} className="rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-soft transition hover:bg-sage/60">Cancel</button>
            {onSave && (
              <button type="submit" disabled={!valid || saving} className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-br from-[#1b5a3f] to-[#103726] px-4 py-2 text-xs font-semibold text-white shadow-md transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40">
                <Check size={14} /> Save changes
              </button>
            )}
          </div>
        </div>
      </motion.form>
    </motion.div>
  )
}

function HealthChip({ row, floating = false }) {
  const { t } = useTranslation()
  const health = HEALTH_STATES.find(state => state.id === row.health) || HEALTH_STATES[0]
  const isAlert = health.id === 'healthy' && needsAttention(row)
  const color = isAlert ? '#9c4314' : health.color
  const label = isAlert ? t('animalsPage.attention') : animalLabel(t, 'health', health.id)
  return (
    <Chip color={color} soft icon={HeartPulse} className={floating ? 'habitat-health-float' : ''}>
      {label}
    </Chip>
  )
}

const fieldClass = 'w-full rounded-[10px] border border-forest-200/80 bg-white px-3 py-2 text-[13px] font-medium text-slate-ink outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15'

function Field({ label, children }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-wider text-slate-soft">{label}</span>
      {children}
    </label>
  )
}

/* ────────────────────────────────────────────────────────────
   Main page
──────────────────────────────────────────────────────────── */
export default function AnimalsPage() {
  const branchId = useAppStore(state => state.selectedBranchId)
  const user = useAuthStore(state => state.user)
  return <AnimalWorkspace key={[user.id, user.farmId, branchId].join(':')} selectedBranchId={branchId} />
}

const TYPE_PILLS = [
  ['all', 'filterAll', Boxes],
  ['room', 'filterRooms', Warehouse],
  ['line', 'filterLines', Rows3],
  ['pond', 'filterPonds', Waves],
]

function AnimalWorkspace({ selectedBranchId }) {
  const { t, i18n } = useTranslation()
  const a = key => t('animalsPage.' + key)
  const fmt = n => n.toLocaleString(i18n.language)
  const farm = useAuthStore(state => state.farm)
  const role = useAuthStore(state => state.user?.role)
  const canEdit = ['owner', 'admin', 'manager'].includes(role)
  const queryClient = useQueryClient()
  const branchRevision = useAppStore(state => state.branchRevision)
  const [error, setError] = useState('')
  const [view, setView] = useState('grid')
  const [register, setRegister] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [filters, setFilters] = useState({ type: 'all', status: 'all', sort: 'recent', search: '' })
  const [openCreate, setOpenCreate] = useState(false)
  const [selectedEnclosure, setSelectedEnclosure] = useState(null)
  const [animalEnclosure, setAnimalEnclosure] = useState(null)
  const [productionEnclosure, setProductionEnclosure] = useState(null)
  const source = useQuery({
    queryKey: ['livestock-habitats', farm?.id, 'workspace', role, branchRevision, selectedBranchId],
    enabled: Boolean(farm?.id),
    queryFn: async () => {
      const [locations, habitats] = await Promise.all([
        listBranches(farm.id), listEnclosures({ includeCounts: true, branchId: selectedBranchId }),
      ])
      if (locations.error || habitats.error) throw new Error(locations.error || habitats.error)
      return { branches: locations.data, habitats: habitats.data }
    },
  })
  const { refetch } = source
  useEffect(() => {
    const refresh = () => refetch()
    window.addEventListener('khamar:enclosures-changed', refresh)
    return () => window.removeEventListener('khamar:enclosures-changed', refresh)
  }, [refetch])
  const branches = source.data?.branches || []
  const habitats = source.data?.habitats || []
  const branchNames = new Map(branches.map(b => [b.id, b.name]))
  const speciesNames = new Map(SPECIES.map(s => [s.id, animalLabel(t, 'species', s.id)]))
  const filtered = filterHabitats(habitats, filters, branchNames, speciesNames)
  const sum = key => habitats.reduce((total, row) => total + (row[key] || 0), 0)
  const head = sum('occupied')
  const taggedTotal = sum('taggedCount')
  const capacity = sum('capacity')
  const utilizationPct = capacity ? Math.round((head * 100) / capacity) : 0
  const attention = habitats.filter(needsAttention).length
  const hasActiveFilters = filters.type !== 'all' || filters.status !== 'all' || Boolean(filters.search.trim())

  const typeCounts = {
    all: habitats.length,
    room: habitats.filter(h => h.type === 'room').length,
    line: habitats.filter(h => h.type === 'line').length,
    pond: habitats.filter(h => h.type === 'pond').length,
  }

  function showHabitats(status = 'all') {
    setRegister(false)
    setFilters({ type: 'all', status, sort: 'recent', search: '' })
  }
  function change(key, value) {
    setFilters(old => ({ ...old, [key]: value }))
  }

  const saveEnclosure = async (updated) => {
    const result = await updateEnclosure(updated.id, updated, farm.id)
    if (result.error) {
      setError(result.error)
      window.dispatchEvent(new Event('khamar:enclosures-changed'))
      return
    }
    setSelectedEnclosure(null)
    setError('')
    refreshLivestock()
  }

  const removeEnclosure = async (id) => {
    const result = await deleteEnclosure(id, farm.id)
    if (result.error) {
      setError(result.error)
      return
    }
    setSelectedEnclosure(null)
    setError('')
    refreshLivestock()
  }

  function refreshLivestock() {
    queryClient.invalidateQueries({ queryKey: ['dashboard', farm.id] })
    queryClient.invalidateQueries({ queryKey: ['livestock-habitats', farm.id] })
    queryClient.invalidateQueries({ queryKey: ['animal-search', farm.id] })
  }

  function openEnclosure(enclosure) {
    setError('')
    setSelectedEnclosure(enclosure)
  }

  return (
    <div className="animal-workspace">
      <header className="animal-hero">
        <div className="animal-hero-copy">
          <p className="animal-hero-pill">
            <GitBranch size={13} aria-hidden="true" />
            {branchNames.get(selectedBranchId) || t('branch.all')}
          </p>
          <h1>{a('title')}</h1>
          <span className="animal-hero-sub">{a('subtitle')}</span>
          <div className="animal-actions">
            {canEdit && (
              <button onClick={() => { setError(''); setOpenCreate(true) }}>
                <Plus size={16} strokeWidth={2.3} />
                {a('newEnclosure')}
              </button>
            )}
            {!register && canEdit && habitats.length > 0 && (
              <button onClick={() => setChoosing(true)}>
                <Tag size={15} />
                {a('addAnimal')}
              </button>
            )}
            <button
              aria-label={t('overview.refresh')}
              title={t('overview.refresh')}
              disabled={source.isFetching}
              onClick={() => {
                setError('')
                refetch()
                queryClient.invalidateQueries({ queryKey: ['animal-search', farm.id] })
              }}
            >
              <RefreshCw size={15} className={source.isFetching ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
      </header>

      {error && !selectedEnclosure && !openCreate && <p className="text-red-700" role="alert">{error}</p>}
      {source.error && <p role="alert" className="text-red-700">{source.error.message}</p>}
      {source.isPending && (
        <div className="animal-panel py-12"><SproutLoader label={t('common.loading')} /></div>
      )}

      {source.data && (
        <>
          <div className="animal-stats">
            <Stat
              icon={Boxes}
              tone="emerald"
              label={a('statEnclosures')}
              value={fmt(habitats.length)}
              detail={a('allHabitats')}
              onClick={() => showHabitats()}
            />
            <Stat
              icon={Users}
              tone="teal"
              label={a('housed')}
              value={fmt(head)}
              detail={`${fmt(taggedTotal)} ${a('tagged')}`}
              onClick={() => setRegister(true)}
            />
            <Stat
              icon={TrendingUp}
              tone="amber"
              label={a('statUtilization')}
              value={capacity ? `${fmt(utilizationPct)}%` : '—'}
              meter={capacity ? utilizationPct : undefined}
              detail={`${fmt(Math.max(0, capacity - head))} ${a('space')}`}
              onClick={() => showHabitats('space')}
            />
            <Stat
              icon={HeartPulse}
              tone="coral"
              label={a('statAttention')}
              value={fmt(attention)}
              alert={attention > 0}
              detail={attention ? a('review') : a('statAttentionSubClear')}
              onClick={() => showHabitats('attention')}
            />
          </div>

          <nav className="animal-tabs" aria-label={a('title')}>
            <button aria-pressed={!register} onClick={() => setRegister(false)}>
              <Warehouse size={16} />
              <span>{a('statEnclosures')}</span>
              <b className="animal-tab-count">{fmt(habitats.length)}</b>
            </button>
            <button aria-pressed={register} onClick={() => setRegister(true)}>
              <Tag size={16} />
              <span>{a('register')}</span>
              <b className="animal-tab-count">{fmt(taggedTotal)}</b>
            </button>
          </nav>

          {register ? (
            <AnimalRegister
              branchId={selectedBranchId}
              habitats={habitats}
              branches={branches}
              onOpen={openEnclosure}
              onAdd={canEdit && habitats.length > 0 ? () => setChoosing(true) : undefined}
              canEdit={canEdit}
              refresh={refreshLivestock}
            />
          ) : (
            <>
              <div className="animal-panel animal-toolbar-card">
                <div className="animal-type-pills" role="group" aria-label={a('tableType')}>
                  {TYPE_PILLS.map(([id, labelKey, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      data-type={id}
                      aria-pressed={filters.type === id}
                      onClick={() => change('type', id)}
                    >
                      <Icon size={14} aria-hidden="true" />
                      <span>{a(labelKey)}</span>
                      <b>{fmt(typeCounts[id])}</b>
                    </button>
                  ))}
                </div>

                <div className="animal-tools">
                  <div className="animal-search-wrap">
                    <Search size={16} aria-hidden="true" />
                    <input
                      type="search"
                      aria-label={a('searchPlaceholder')}
                      placeholder={a('searchPlaceholder')}
                      value={filters.search}
                      onChange={e => change('search', e.target.value)}
                    />
                  </div>
                  <select aria-label={a('condition')} value={filters.status} onChange={e => change('status', e.target.value)}>
                    {['all', 'attention', 'space', 'empty', 'full', 'untagged'].map(key => (
                      <option key={key} value={key}>{a(key === 'all' ? 'condition' : key)}</option>
                    ))}
                  </select>
                  <select aria-label={a('sort')} value={filters.sort} onChange={e => change('sort', e.target.value)}>
                    {['recent', 'name', 'capacity', 'check'].map(key => (
                      <option key={key} value={key}>{a(key)}</option>
                    ))}
                  </select>
                  <div className="animal-switch" role="group" aria-label={a('grid')}>
                    {[['grid', LayoutGrid], ['list', List]].map(([key, Icon]) => (
                      <button key={key} type="button" aria-label={a(key)} title={a(key)} aria-pressed={view === key} onClick={() => setView(key)}>
                        <Icon size={16} />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="animal-caption" role="status">
                  <span>{fmt(filtered.length)} / {fmt(habitats.length)} {a('statEnclosures')}</span>
                  {hasActiveFilters && (
                    <button type="button" onClick={() => showHabitats()}>{a('reset')}</button>
                  )}
                </div>
              </div>

              {!filtered.length ? (
                <div className="animal-panel animal-empty-card">
                  <div className="animal-empty-art" aria-hidden="true">
                    <img src={enclosureRoomImg} alt="" />
                  </div>
                  <strong>{habitats.length ? a('noMatches') : a('emptyTitle')}</strong>
                  {!habitats.length && <p>{a('emptyDesc')}</p>}
                  {!habitats.length && canEdit && (
                    <button type="button" className="animal-register-button animal-register-primary mt-2" onClick={() => { setError(''); setOpenCreate(true) }}>
                      <Plus size={16} />
                      {a('newEnclosure')}
                    </button>
                  )}
                  {habitats.length > 0 && hasActiveFilters && (
                    <button type="button" className="animal-register-button mt-2" onClick={() => showHabitats()}>
                      {a('reset')}
                    </button>
                  )}
                </div>
              ) : view === 'grid' ? (
                <div className="habitat-grid">
                  {filtered.map((enc, idx) => (
                    <EnclosureCard
                      key={enc.id}
                      enc={enc}
                      index={idx}
                      branchName={branchNames.get(enc.branchId)}
                      onOpen={openEnclosure}
                      onAdd={canEdit ? setAnimalEnclosure : undefined}
                      onRecord={canEdit ? setProductionEnclosure : undefined}
                    />
                  ))}
                </div>
              ) : (
                <EnclosureTable rows={filtered} branches={branches} onOpen={openEnclosure} />
              )}
            </>
          )}
        </>
      )}

      {choosing && (
        <Dialog open onOpenChange={setChoosing}>
          <DialogContent className="max-w-lg rounded-[20px]">
            <DialogHeader><DialogTitle>{a('chooseHome')}</DialogTitle></DialogHeader>
            <div className="grid max-h-[62dvh] gap-2.5 overflow-y-auto pr-1">
              {habitats.map(row => (
                <button
                  key={row.id}
                  disabled={row.taggedCount >= row.capacity}
                  className="habitat-picker-row"
                  onClick={() => { setChoosing(false); setAnimalEnclosure(row) }}
                >
                  <img src={habitatArt(row.type)} alt="" className="habitat-picker-thumb" />
                  <div className="min-w-0 flex-1 text-left">
                    <strong className="block truncate text-sm text-forest-900">{row.name}</strong>
                    <span className="block truncate text-xs text-forest-700/75">
                      {speciesNames.get(row.speciesId)} · {branchNames.get(row.branchId)}
                    </span>
                    <span className="block text-[11px] font-semibold text-emerald-800">
                      {row.occupied} / {row.capacity} · {row.taggedCount} {a('tagged')}
                    </span>
                  </div>
                  <AnimalPortrait animal={{ species: row.speciesId, tag: row.name }} className="habitat-picker-portrait" decorative />
                </button>
              ))}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {openCreate && (
        <CreateEnclosureModal
          open
          error={error}
          onClose={() => { setError(''); setOpenCreate(false) }}
          branches={branches}
          selectedBranchId={selectedBranchId}
          onCreate={async (enclosure) => {
            const result = await createEnclosure({ ...enclosure, farmId: farm.id })
            if (result.error) {
              setError(result.error)
              return
            }
            showHabitats()
            setError('')
            refreshLivestock()
            setOpenCreate(false)
          }}
        />
      )}

      <AnimatePresence>
        {selectedEnclosure && (
          <ManageEnclosureModal
            key={selectedEnclosure.id}
            enclosure={selectedEnclosure}
            branches={branches}
            error={error}
            onClose={() => { setError(''); setSelectedEnclosure(null) }}
            onSave={canEdit ? saveEnclosure : undefined}
            onDelete={['owner', 'admin'].includes(role) ? removeEnclosure : undefined}
            onRecord={canEdit ? () => {
              setProductionEnclosure(selectedEnclosure)
              setSelectedEnclosure(null)
            } : undefined}
            onAddAnimal={canEdit ? () => {
              setAnimalEnclosure(selectedEnclosure)
              setSelectedEnclosure(null)
            } : undefined}
          />
        )}
      </AnimatePresence>

      <AddAnimalModal
        key={animalEnclosure?.id || 'closed'}
        open={Boolean(animalEnclosure)}
        onOpenChange={(open) => {
          if (!open) setAnimalEnclosure(null)
        }}
        enclosure={animalEnclosure}
        onSaved={refreshLivestock}
      />

      {productionEnclosure && (
        <ProductionDialog
          open
          defaultEnclosure={productionEnclosure}
          defaultType={['harvest', 'milk', 'egg'].find(type => productionEnclosure.productionTypes?.includes(type)) || 'weight'}
          onOpenChange={open => { if (!open) setProductionEnclosure(null) }}
          onSaved={refreshLivestock}
        />
      )}
    </div>
  )
}

/* ────────────────────────────────────────────────────────────
   Upgraded List / Table View
──────────────────────────────────────────────────────────── */
function EnclosureTable({ rows, branches, onOpen }) {
  const { t } = useTranslation()
  return (
    <div className="ws-table-card">
      <div className="overflow-x-auto">
        <table className="ws-table min-w-[940px]">
          <thead>
            <tr>
              {[
                'animalsPage.tableEnclosure',
                'ops.branch',
                'animalsPage.tableType',
                'animalsPage.tableSpecies',
                'animalsPage.tableOccupancy',
                'animalsPage.tableHealth',
                'animalsPage.tableSize',
              ].map(key => (
                <th key={key}>{t(key)}</th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => {
              const type = enclosureType(e.type)
              const TypeIcon = type.icon
              const branchName = branches.find((branch) => branch.id === e.branchId)?.name
              return (
                <tr key={e.id} className="habitat-table-row" data-type={type.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <img src={habitatArt(type.id)} alt="" className="habitat-table-thumb" />
                      <div className="min-w-0">
                        <div className="font-bold text-forest-900">{e.name}</div>
                        {e.barnId && e.barnId !== '—' && <div className="text-xs text-forest-700/60">{e.barnId}</div>}
                      </div>
                    </div>
                  </td>
                  <td className="text-forest-800">{branchName || '—'}</td>
                  <td>
                    <span className="habitat-table-type" data-type={type.id}>
                      <TypeIcon size={13} aria-hidden="true" />
                      {animalLabel(t, 'type', type.id)}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-2.5">
                      <AnimalPortrait animal={{ species: e.speciesId, tag: e.name }} className="habitat-table-portrait" decorative />
                      <div>
                        <span className="font-semibold text-forest-900">{animalLabel(t, 'species', e.speciesId)}</span>
                        {e.speciesNote && <span className="block text-xs text-forest-700/65">{e.speciesNote}</span>}
                      </div>
                    </div>
                  </td>
                  <td className="w-52">
                    <div className="mb-1 text-xs font-semibold text-forest-900 tabular-nums">
                      {e.occupied} / {e.capacity} <span className="font-normal text-forest-700/65">· {e.taggedCount} {t('animalsPage.tagged')}</span>
                    </div>
                    <OccupancyBar occupied={e.occupied} capacity={e.capacity} tagged={e.taggedCount} />
                  </td>
                  <td>
                    <HealthChip row={e} />
                    {e.sickCount > 0 && <p className="mt-1 text-xs font-medium text-amber-800">{t(e.type === 'pond' ? 'animalsPage.affectedBadge' : 'animalsPage.sickBadge', { count: e.sickCount })}</p>}
                    {e.flaggedCount > 0 && <p className="mt-0.5 text-xs font-medium text-amber-800">{e.flaggedCount} {t('animalsPage.flagged')}</p>}
                  </td>
                  <td className="tabular-nums font-medium text-forest-800">
                    {e.size} {type.sizeUnit}
                  </td>
                  <td className="text-right">
                    <button
                      onClick={() => onOpen(e)}
                      aria-label={`Manage ${e.name}`}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-forest-200/80 bg-white px-2.5 text-xs font-semibold text-forest-800 transition hover:bg-emerald-50 hover:border-emerald-300"
                    >
                      {t('animalsPage.manage')}
                      <ChevronRight size={14} />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
