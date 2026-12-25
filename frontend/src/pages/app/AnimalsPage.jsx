import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import AnimalRegister from '@/components/animals/AnimalRegister'
import { animalLabel } from '@/components/animals/animalLabels'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { checkDate, occupancyPercent, filterHabitats, needsAttention } from '@/lib/habitats'
import { farmDate } from '@/lib/farmDates'
import './AnimalsPage.css'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Beef, Warehouse, Waves, Rows3, Plus, Tag, RefreshCw, LayoutGrid, List,
  ChevronRight, X, Bird, Fish, Rabbit, HeartPulse,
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
const ENCLOSURE_TYPES = [
  {
    id: 'room',
    icon: Warehouse,
    label: 'Room',
    hint: 'Housing for poultry, rabbits, etc.',
    sizeLabel: 'Floor area',
    sizeUnit: 'm²',
    capacityLabel: 'Max headcount',
    accent: 'var(--color-forest-500)',
  },
  {
    id: 'line',
    icon: Rows3,
    label: 'Line',
    hint: 'Tether/stanchion line for cattle, goats, sheep',
    sizeLabel: 'Line length',
    sizeUnit: 'm',
    capacityLabel: 'Seats on line',
    accent: 'var(--color-warn-500)',
  },
  {
    id: 'pond',
    icon: Waves,
    label: 'Pond',
    hint: 'Water body for fish, shrimp, ducks',
    sizeLabel: 'Surface area',
    sizeUnit: 'm²',
    capacityLabel: 'Stocking density (max)',
    accent: 'var(--color-info-500)',
  },
]

function enclosureType(id) {
  return ENCLOSURE_TYPES.find(type => type.id === id) || {
    id, icon: Warehouse, label: id || 'Enclosure', sizeUnit: 'm²', capacityLabel: 'Max headcount',
    accent: 'var(--color-forest-500)',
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
  { id: 'healthy',   label: 'Healthy',   color: '#206143' },
  { id: 'watch',     label: 'Watch',     color: '#88420e' },
  { id: 'treatment', label: 'Treatment', color: '#a02b1f' },
  { id: 'quarantine',label: 'Quarantine',color: '#20597c' },
]

/* ────────────────────────────────────────────────────────────
   Small UI atoms
──────────────────────────────────────────────────────────── */
const Chip = ({ children, color, soft, icon: Icon, className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${className}`}
    style={{
      color: soft ? color : '#fff',
      background: soft ? `color-mix(in srgb, ${color} 10%, white)` : color,
    }}
  >
    {Icon && <Icon size={11} />}
    {children}
  </span>
)

function Stat({ icon: Icon, label, value, detail, onClick, alert }) {
  return <button className="animal-stat" data-alert={alert || undefined} onClick={onClick}>
    <span><Icon size={18} />{label}</span>
    <strong>{value}</strong>
    <small>{detail} <ChevronRight size={14} /></small>
  </button>
}

const OccupancyBar = ({ occupied, capacity }) => {
  const pct = occupancyPercent({ occupied, capacity })
  const color =
    pct >= 95 ? 'var(--color-alert-500)'
    : pct >= 80 ? 'var(--color-warn-500)'
    : 'var(--color-forest-500)'
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-cream-200">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, background: color }}
        />
      </div>
      <span className="w-10 text-right text-[11px] font-semibold tabular-nums text-slate-soft">
        {pct}%
      </span>
    </div>
  )
}

/* ────────────────────────────────────────────────────────────
   Enclosure card
──────────────────────────────────────────────────────────── */
function HabitatScene({ type }) {
  return <svg aria-hidden="true" className="habitat-scene" viewBox="0 0 220 140" fill="none">
    <defs>
      <linearGradient id={`scene-sky-${type}`} x1="110" y1="8" x2="110" y2="140" gradientUnits="userSpaceOnUse">
        <stop stopColor="white" stopOpacity=".92" />
        <stop offset="1" stopColor="white" stopOpacity=".18" />
      </linearGradient>
      <filter id={`scene-shadow-${type}`} x="-20%" y="-20%" width="140%" height="150%">
        <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="currentColor" floodOpacity=".16" />
      </filter>
    </defs>
    <rect x="2" y="4" width="216" height="132" rx="28" fill={`url(#scene-sky-${type})`} opacity=".78" />
    <circle cx="178" cy="35" r="18" fill="#f7c86d" opacity=".9" />
    <circle cx="178" cy="35" r="24" fill="#f7c86d" opacity=".12" />
    <path d="M14 95C43 72 72 80 96 91C124 104 156 82 206 97V136H14Z" fill="currentColor" opacity=".10" />
    <path d="M2 116C48 99 79 112 112 119C151 128 184 105 218 112V140H2Z" fill="currentColor" opacity=".16" />

    {type === 'pond' ? <>
      <path d="M32 102C52 79 91 78 125 88C159 98 180 89 205 105C189 128 149 132 111 124C72 116 47 128 32 102Z" fill="#89ccd1" stroke="currentColor" strokeWidth="3" />
      <path d="M49 107C75 119 100 107 126 114C151 121 174 111 193 111" stroke="#f4ffff" strokeWidth="3" strokeLinecap="round" opacity=".9" />
      <path d="M83 91C95 84 110 84 122 92C109 100 94 100 83 91Z" fill="#f8fbf3" stroke="currentColor" strokeWidth="2.4" />
      <path d="M122 92L135 84V100Z" fill="#f8fbf3" stroke="currentColor" strokeWidth="2.4" />
      <circle cx="94" cy="90" r="2" fill="currentColor" />
      <path d="M22 119L27 82M31 123L40 92M190 121L183 88M202 118L207 96" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <path d="M27 82L18 74M27 82L35 74M183 88L174 78M183 88L194 79M40 92L32 84M207 96L199 87" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M143 68Q153 60 163 68M151 78Q161 70 171 78" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".55" />
    </> : type === 'line' ? <>
      <g filter={`url(#scene-shadow-${type})`}>
        <path d="M34 96L92 71L150 91L95 116Z" fill="#f7edc8" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M92 71L92 35L150 55L150 91Z" fill="#fffaf0" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M34 96L34 60L92 35L92 71Z" fill="#cfb276" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M34 60L92 35L150 55L92 80Z" fill="#aa6f3b" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M48 64L92 48L136 59M48 64V96M92 48V80M136 59V91" stroke="#f7edc8" strokeWidth="4" strokeLinejoin="round" />
        <path d="M80 92V78H105V101" fill="#fffaf0" stroke="currentColor" strokeWidth="3" />
      </g>
      <path d="M23 119V87M58 119V98M176 119V84M204 119V91" stroke="#9a7043" strokeWidth="5" strokeLinecap="round" />
      <path d="M23 100L176 89M58 112L204 101M23 111L176 100M58 122L204 111" stroke="#8f653a" strokeWidth="3" />
      <circle cx="166" cy="70" r="8" fill="#debd78" stroke="currentColor" strokeWidth="2" />
      <circle cx="163" cy="67" r="2" fill="currentColor" />
    </> : <>
      <g filter={`url(#scene-shadow-${type})`}>
        <path d="M54 111V69L92 43L130 69V111Z" fill="#fffaf0" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M130 111V69L176 57V111Z" fill="#c9dfbd" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M43 70L92 35L140 69L130 77L92 48L53 77Z" fill="currentColor" />
        <path d="M92 35L140 69L176 57L123 27Z" fill="var(--ink)" opacity=".88" />
        <path d="M75 111V81H105V111M75 81L105 111M105 81L75 111" stroke="currentColor" strokeWidth="3" />
        <path d="M145 71H162V84H145Z" fill="#fffaf0" stroke="currentColor" strokeWidth="2.5" />
        <path d="M153 71V84" stroke="currentColor" strokeWidth="2" />
      </g>
      <path d="M36 119V82M36 82L29 72M36 82L43 72M194 119V77M194 77Q205 62 194 48Q183 62 194 77Z" fill="currentColor" fillOpacity=".18" stroke="currentColor" strokeWidth="2.5" />
      <path d="M14 126H206" stroke="currentColor" strokeWidth="3" strokeLinecap="round" opacity=".28" />
    </>}

    <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".62">
      <path d="M20 48Q24 43 28 48Q32 43 36 48" />
      <path d="M154 35Q158 30 162 35Q166 30 170 35" />
    </g>
  </svg>
}

export function EnclosureCard({ enc, branchName, onOpen, onAdd, onRecord }) {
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
  const alerts = [
    enc.sickCount > 0 && a(enc.type === 'pond' ? 'affectedBadge' : 'sickBadge', { count: number(enc.sickCount) }),
    enc.flaggedCount > 0 && number(enc.flaggedCount) + ' ' + a('flagged'),
  ].filter(Boolean)

  return <article className="habitat-card" data-type={type.id} aria-label={enc.name}>
    <header>
      <HabitatScene type={type.id} />
      <span><TypeIcon size={15} />{animalLabel(t, 'type', type.id)} · {number(enc.size)} {type.sizeUnit}</span>
      <h3>{enc.name}</h3>
      {(branchName || enc.barnId) && <p><MapPin size={13} />{[branchName, enc.barnId].filter(Boolean).join(' / ')}</p>}
    </header>
    <div className="habitat-body">
      <div className="habitat-pair">
        <div><strong>{animalLabel(t, 'species', enc.speciesId)}</strong>
          {enc.speciesNote && <p>{enc.speciesNote}</p>}
          {enc.ageDays > 0 && <p>{a('ageInDays', { n: number(enc.ageDays) })}</p>}
        </div>
        {enc.occupied || needsAttention(enc) ? <HealthChip row={enc} /> : <span>{a('empty')}</span>}
      </div>
      {alerts.length > 0 && <p className="habitat-alert"><AlertTriangle size={14} />{alerts.join(' · ')}</p>}
      <div className="habitat-capacity" data-level={free <= 0 ? 'full' : percent >= 80 ? 'high' : 'normal'}>
        <div className="habitat-pair">
          <span aria-label={a('occupancy')}><b>{number(enc.occupied)}</b> / {number(enc.capacity)}</span>
          <strong>{free <= 0 ? a('full') : a('availableSpaces', { n: number(free) })}</strong>
        </div>
        <div className="habitat-meter" aria-hidden="true"><div style={{ width: percent + '%' }} /></div>
        <div className="habitat-pair">
          <span><Tag size={13} />{number(tagged)} {a('tagged')}{enc.occupied > tagged && ' · ' + a('missingTags', { n: number(enc.occupied - tagged) })}</span>
          <span>{number(percent)}%</span>
        </div>
      </div>
      <p className="habitat-check"><CalendarDays size={14} />
        {checked ? a('checkedPrefix') + ' · ' + new Date(checked).toLocaleDateString(locale, { dateStyle: 'medium', timeZone: 'UTC' }) : a('unchecked')}
      </p>
    </div>
    <footer>
      <button className="habitat-open" onClick={() => onOpen(enc)}>{a('manage')}<ChevronRight size={15} /></button>
      {onAdd && tagged < enc.capacity && <button onClick={() => onAdd(enc)}><Plus size={15} />{a('addAnimal')}</button>}
      {onRecord && <button title={t('overview.actions.production')} aria-label={t('overview.actions.production')} onClick={() => onRecord(enc)}><TrendingUp size={18} /></button>}
    </footer>
  </article>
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-ink/40 p-4 backdrop-blur-sm">
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl"
        style={{ border: '1px solid var(--color-cream-200)' }}
      >
        <div className="flex items-center justify-between border-b border-cream-200 px-5 py-4">
          <div>
            <h2 className="text-[15px] font-bold text-slate-ink">New Enclosure</h2>
            <p className="text-[11px] text-slate-soft">Define a space, its size, and its species.</p>
          </div>
          <button onClick={onClose} disabled={saving} className="rounded-md p-1.5 text-slate-soft hover:bg-cream-100">
            <X size={16} />
          </button>
        </div>

        <div className="max-h-[70vh] space-y-4 overflow-y-auto p-5">
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          {/* Type */}
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-soft">
              Enclosure type
            </label>
            <div className="grid grid-cols-3 gap-2">
              {ENCLOSURE_TYPES.map((t) => {
                const Icon = t.icon
                const active = type === t.id
                return (
                  <button
                    key={t.id}
                    onClick={() => {
                      setType(t.id)
                      const options = speciesFor(t.id)
                      if (!options.some(species => species.id === speciesId)) {
                        setSpeciesId(options[0].id)
                        setSpeciesNote('')
                      }
                    }}
                    className="flex flex-col items-center gap-1.5 rounded-xl border p-3 transition-all"
                    style={{
                      borderColor: active ? t.accent : 'var(--color-cream-200)',
                      background: active ? `color-mix(in srgb, ${t.accent} 8%, white)` : '#fff',
                    }}
                  >
                    <Icon size={18} style={{ color: active ? t.accent : 'var(--color-slate-soft)' }} />
                    <span
                      className="text-[12px] font-semibold"
                      style={{ color: active ? t.accent : 'var(--color-slate-ink)' }}
                    >
                      {t.label}
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-soft">{cfg.hint}</p>
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-soft">Branch</label>
            <select value={branchId} onChange={(event) => setBranchId(event.target.value)} className="w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-[13px] outline-none focus:border-forest-500 focus:ring-2 focus:ring-forest-500/20" required>
              {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
          </div>

          {/* Name + Barn */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-soft">
                Name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`e.g. ${type === 'room' ? 'Broiler House A' : type === 'line' ? 'Dairy Line 1' : 'North Pond'}`}
                className="w-full rounded-lg border border-cream-200 px-3 py-2 text-[13px] outline-none focus:border-forest-500 focus:ring-2 focus:ring-forest-500/20"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-soft">
                Location / Barn
              </label>
              <input
                value={barnId}
                onChange={(e) => setBarnId(e.target.value)}
                placeholder="Barn 1 / Field 2"
                className="w-full rounded-lg border border-cream-200 px-3 py-2 text-[13px] outline-none focus:border-forest-500 focus:ring-2 focus:ring-forest-500/20"
              />
            </div>
          </div>

          {/* Species */}
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-soft">
              Species
            </label>
            <div className="flex flex-wrap gap-1.5">
              {allowedSpecies.map((s) => {
                const Icon = s.icon
                const active = speciesId === s.id
                return (
                  <button
                    key={s.id}
                    onClick={() => { if (speciesId !== s.id) setSpeciesNote(''); setSpeciesId(s.id) }}
                    className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition-all"
                    style={{
                      borderColor: active ? 'var(--color-forest-500)' : 'var(--color-cream-200)',
                      background: active ? 'var(--color-forest-50)' : '#fff',
                      color: active ? 'var(--color-forest-700)' : 'var(--color-slate-mid)',
                    }}
                  >
                    <Icon size={13} />
                    {s.label}
                  </button>
                )
              })}
            </div>
            <input
              value={speciesNote}
              onChange={(e) => setSpeciesNote(e.target.value)}
              placeholder={SPECIES.find((s) => s.id === speciesId)?.defaultBreed || 'Breed / strain note'}
              className="mt-2 w-full rounded-lg border border-cream-200 px-3 py-2 text-[13px] outline-none focus:border-forest-500 focus:ring-2 focus:ring-forest-500/20"
            />
          </div>

          {/* Size + Capacity */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-soft">
                {cfg.sizeLabel} ({cfg.sizeUnit})
              </label>
              <input
                type="number"
                min="0.01"
                value={size}
                onChange={(e) => setSize(e.target.value)}
                placeholder={type === 'line' ? '60' : type === 'pond' ? '900' : '240'}
                className="w-full rounded-lg border border-cream-200 px-3 py-2 text-[13px] tabular-nums outline-none focus:border-forest-500 focus:ring-2 focus:ring-forest-500/20"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-soft">
                {cfg.capacityLabel}
              </label>
              <input
                type="number"
                min="1"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                placeholder={type === 'line' ? '40' : '5000'}
                className="w-full rounded-lg border border-cream-200 px-3 py-2 text-[13px] tabular-nums outline-none focus:border-forest-500 focus:ring-2 focus:ring-forest-500/20"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-soft">
              Notes
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Ventilation, water source, feed schedule…"
              className="w-full resize-none rounded-lg border border-cream-200 px-3 py-2 text-[13px] outline-none focus:border-forest-500 focus:ring-2 focus:ring-forest-500/20"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-cream-200 bg-cream-50 px-5 py-3">
          <button
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-[13px] font-semibold text-slate-soft hover:bg-cream-100"
          >
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={!valid || saving}
            className="rounded-lg bg-forest-600 px-4 py-2 text-[13px] font-semibold text-white shadow-sm transition-all hover:bg-forest-700 disabled:opacity-40"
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-ink/50 p-3 backdrop-blur-sm sm:p-6"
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
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-cream-200 bg-white shadow-2xl"
      >
        <div className="relative overflow-hidden border-b border-cream-200 bg-gradient-to-br from-forest-900 via-forest-800 to-forest-600 px-5 py-5 text-white sm:px-6">
          <div className="absolute -right-10 -top-16 h-48 w-48 rounded-full border border-white/10" />
          <div className="relative flex items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-fresh-200">
                <type.icon size={13} /> {type.label} management
              </span>
              <h2 id="manage-enclosure-title" className="mt-1 text-xl font-bold text-white">{enclosure.name}</h2>
              <p className="mt-1 text-xs text-white/65">Update capacity, stock, health and habitat details.</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {onAddAnimal && <button type="button" disabled={saving} onClick={onAddAnimal} className="rounded-lg bg-fresh-300 px-3 py-2 text-xs font-bold text-forest-950 transition hover:bg-fresh-200">
                Add animals
              </button>}
              <button type="button" disabled={saving} onClick={onClose} aria-label="Close enclosure management" className="rounded-lg p-2 text-white/75 transition hover:bg-white/10 hover:text-white">
                <X size={17} />
              </button>
            </div>
          </div>
          <div className="relative mt-5 grid grid-cols-[1fr_auto] items-end gap-3">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-white/70">
                <span>Current occupancy</span>
                <span className="font-semibold text-white">{Number.isFinite(occupied) && capacity > 0 ? Math.round((occupied / capacity) * 100) : 0}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/15">
                <motion.div className="h-full rounded-full bg-fresh-300" animate={{ width: `${Math.min(capacity > 0 ? (occupied / capacity) * 100 : 0, 100)}%` }} transition={{ duration: 0.35 }} />
              </div>
            </div>
            <span className="text-right text-xs text-white/70">{Number.isFinite(occupied) ? occupied.toLocaleString() : 0} / {capacity > 0 ? capacity.toLocaleString() : 0}</span>
          </div>
        </div>

        <div className="max-h-[65vh] space-y-5 overflow-y-auto p-5 sm:p-6">
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
          {onRecord && <button type="button" disabled={saving} onClick={onRecord} className="rounded-lg bg-forest-700 px-3 py-2 text-xs font-semibold text-white">
            {t('overview.actions.production')}
          </button>}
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

          <section className="rounded-xl border border-cream-200 bg-cream-50 p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-ink">Manage occupancy</h3>
                <p className="mt-0.5 text-[11px] text-slate-soft">Headcount cannot exceed enclosure capacity.</p>
              </div>
              <Users size={17} className="text-forest-600" />
            </div>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Remove one animal" onClick={() => update('occupied', Math.max(0, occupied - 1))} disabled={!Number.isFinite(occupied) || occupied <= 0} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-cream-200 bg-white text-slate-mid transition hover:border-forest-300 hover:text-forest-700 disabled:opacity-40">
                <Minus size={16} />
              </button>
              <input type="number" min="0" max={capacity || undefined} step="1" value={form.occupied} onChange={(event) => update('occupied', event.target.value)} aria-label="Current animal count" className={`${fieldClass} h-10 text-center text-base font-bold tabular-nums`} required />
              <button type="button" aria-label="Add one animal" onClick={() => update('occupied', Math.min(capacity, occupied + 1))} disabled={!Number.isFinite(occupied) || occupied >= capacity} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-cream-200 bg-white text-slate-mid transition hover:border-forest-300 hover:text-forest-700 disabled:opacity-40">
                <Plus size={16} />
              </button>
              <span className="ml-1 shrink-0 text-xs text-slate-soft">head</span>
            </div>
            {enclosure.taggedCount > 0 && <p className="mt-2 text-xs text-forest-700">{t('animalsPage.minimum', { n: enclosure.taggedCount })}</p>}
            <details className="mt-3 text-sm" onToggle={event => setRosterOpen(event.currentTarget.open)}>
              <summary>{t('animalPicker.roster')}</summary>
              {rosterOpen && <div className="mt-2"><AnimalSearch enclosureId={enclosure.id} /></div>}
            </details>
            {occupied > capacity && <p className="mt-2 text-xs font-medium text-alert-600">Headcount is above capacity. Lower it or increase capacity to save.</p>}
          </section>

          <section className="rounded-xl border border-amber-200/80 bg-[#fffaf0] p-4">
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

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-cream-200 bg-cream-50 px-5 py-3 sm:px-6">
          {onDelete && <button type="button" disabled={saving} onClick={async () => {
            if (window.confirm(`Delete ${enclosure.name}? This cannot be undone.`)) {
              setSaving(true)
              await onDelete(enclosure.id)
              setSaving(false)
            }
          }} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-alert-600 transition hover:bg-alert-50">
            <Trash2 size={14} /> Delete enclosure
          </button>}
          <div className="ml-auto flex items-center gap-2">
            <button type="button" disabled={saving} onClick={onClose} className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-soft transition hover:bg-cream-100">Cancel</button>
            {onSave && <button type="submit" disabled={!valid || saving} className="inline-flex items-center gap-1.5 rounded-lg bg-forest-700 px-4 py-2 text-xs font-semibold text-white shadow-soft transition hover:bg-forest-800 disabled:cursor-not-allowed disabled:opacity-40">
              <Check size={14} /> Save changes
            </button>}
          </div>
        </div>
      </motion.form>
    </motion.div>
  )
}

function HealthChip({ row }) {
  const { t } = useTranslation()
  const health = HEALTH_STATES.find(state => state.id === row.health) || HEALTH_STATES[0]
  if (health.id === 'healthy' && needsAttention(row)) {
    return <Chip color="#974312" soft icon={HeartPulse}>{t('animalsPage.attention')}</Chip>
  }
  return <Chip color={health.color} soft icon={HeartPulse}>{animalLabel(t, 'health', health.id)}</Chip>
}

const fieldClass = 'w-full rounded-lg border border-cream-200 bg-white px-3 py-2 text-[13px] text-slate-ink outline-none transition focus:border-forest-500 focus:ring-2 focus:ring-forest-500/15'

function Field({ label, children }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-soft">{label}</span>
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
  const capacity = sum('capacity')
  const attention = habitats.filter(needsAttention).length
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
        <div>
          <p><GitBranch size={15} />{branchNames.get(selectedBranchId) || t('branch.all')}</p>
          <h1>{a('title')}</h1>
          <div className="animal-actions">
            {canEdit && <button onClick={() => { setError(''); setOpenCreate(true) }}><Plus size={17} />{a('newEnclosure')}</button>}
            {!register && canEdit && habitats.length > 0 && <button onClick={() => setChoosing(true)}><Tag size={16} />{a('addAnimal')}</button>}
            <button aria-label={t('overview.refresh')} title={t('overview.refresh')} disabled={source.isFetching}
              onClick={() => { setError(''); refetch(); queryClient.invalidateQueries({ queryKey: ['animal-search', farm.id] }) }}>
              <RefreshCw size={16} className={source.isFetching ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
      </header>
      {error && !selectedEnclosure && !openCreate && <p className="text-red-700" role="alert">{error}</p>}
      {source.error && <p role="alert" className="text-red-700">{source.error.message}</p>}
      {source.isPending && <SproutLoader label={t('common.loading')} />}
      {source.data && <>
        <div className="animal-stats">
          <Stat icon={Boxes} label={a('statEnclosures')} value={fmt(habitats.length)} detail={a('allHabitats')} onClick={() => showHabitats()} />
          <Stat icon={Users} label={a('housed')} value={fmt(head)} detail={fmt(sum('taggedCount')) + ' ' + a('tagged')} onClick={() => setRegister(true)} />
          <Stat icon={TrendingUp} label={a('statUtilization')} value={capacity ? fmt(Math.round(head * 100 / capacity)) + '%' : '—'}
            detail={fmt(Math.max(0, capacity - head)) + ' ' + a('space')} onClick={() => showHabitats('space')} />
          <Stat icon={HeartPulse} label={a('statAttention')} value={fmt(attention)} alert={attention > 0}
            detail={attention ? a('review') : a('statAttentionSubClear')} onClick={() => showHabitats('attention')} />
        </div>
        <nav className="animal-tabs">
          <button aria-pressed={!register} onClick={() => setRegister(false)}><Warehouse size={17} />{a('statEnclosures')}</button>
          <button aria-pressed={register} onClick={() => setRegister(true)}><Tag size={17} />{a('register')}</button>
        </nav>
        {register ? <AnimalRegister branchId={selectedBranchId} habitats={habitats} branches={branches}
          onOpen={openEnclosure} onAdd={canEdit && habitats.length > 0 ? () => setChoosing(true) : undefined}
          canEdit={canEdit} refresh={refreshLivestock} /> : <>
          <div className="animal-panel">
            <div className="animal-tools">
              <input type="search" aria-label={a('searchPlaceholder')} placeholder={a('searchPlaceholder')}
                value={filters.search} onChange={e => change('search', e.target.value)} />
              <select aria-label={a('tableType')} value={filters.type} onChange={e => change('type', e.target.value)}>
                {['all','room','line','pond'].map((id, i) => <option key={id} value={id}>{a(['filterAll','filterRooms','filterLines','filterPonds'][i])}</option>)}
              </select>
              <select aria-label={a('condition')} value={filters.status} onChange={e => change('status', e.target.value)}>
                {['all','attention','space','empty','full','untagged'].map(key => <option key={key} value={key}>{a(key === 'all' ? 'condition' : key)}</option>)}
              </select>
              <select aria-label={a('sort')} value={filters.sort} onChange={e => change('sort', e.target.value)}>
                {['recent','name','capacity','check'].map(key => <option key={key} value={key}>{a(key)}</option>)}
              </select>
              <div className="animal-switch">
                {[['grid', LayoutGrid], ['list', List]].map(([key, Icon]) => <button key={key} aria-label={a(key)}
                  aria-pressed={view === key} onClick={() => setView(key)}><Icon size={17} /></button>)}
              </div>
            </div>
            <div className="animal-caption" role="status">
              {fmt(filtered.length)} / {fmt(habitats.length)} {a('statEnclosures')}
              {(filters.type !== 'all' || filters.status !== 'all' || filters.search) && <button onClick={() => showHabitats()}>{a('reset')}</button>}
            </div>
          </div>
          {!filtered.length ? <div className="animal-panel py-10 text-center">
            <Warehouse size={26} className="mx-auto mb-3" />
            <strong>{habitats.length ? a('noMatches') : a('emptyTitle')}</strong>
            {!habitats.length && <p>{a('emptyDesc')}</p>}
          </div> : view === 'grid' ? <div className="habitat-grid">
            {filtered.map(enc => <EnclosureCard key={enc.id} enc={enc} branchName={branchNames.get(enc.branchId)} onOpen={openEnclosure}
              onAdd={canEdit ? setAnimalEnclosure : undefined} onRecord={canEdit ? setProductionEnclosure : undefined} />)}
          </div> : <EnclosureTable rows={filtered} branches={branches} onOpen={openEnclosure} />}
        </>}
      </>}

      {choosing && <Dialog open onOpenChange={setChoosing}>
        <DialogContent>
          <DialogHeader><DialogTitle>{a('chooseHome')}</DialogTitle></DialogHeader>
          <div className="grid max-h-[60dvh] gap-2 overflow-y-auto">
            {habitats.map(row => <button key={row.id} disabled={row.taggedCount >= row.capacity}
              className="rounded-xl border border-forest-100 p-3 text-left hover:bg-forest-50 disabled:opacity-50"
              onClick={() => { setChoosing(false); setAnimalEnclosure(row) }}>
              <strong>{row.name}</strong> · {speciesNames.get(row.speciesId)}
              <span className="block text-sm">{branchNames.get(row.branchId)} · {row.occupied} / {row.capacity} · {row.taggedCount} {a('tagged')}</span>
            </button>)}
          </div>
        </DialogContent>
      </Dialog>}
      {openCreate && <CreateEnclosureModal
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
      />}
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
      <AddAnimalModal key={animalEnclosure?.id || "closed"}
        open={Boolean(animalEnclosure)}
        onOpenChange={(open) => {
          if (!open) setAnimalEnclosure(null)
        }}
        enclosure={animalEnclosure}
        onSaved={refreshLivestock}
      />
      {productionEnclosure && <ProductionDialog open defaultEnclosure={productionEnclosure}
        defaultType={['harvest', 'milk', 'egg'].find(type => productionEnclosure.productionTypes?.includes(type)) || 'weight'}
        onOpenChange={open => { if (!open) setProductionEnclosure(null) }} onSaved={refreshLivestock} />}
    </div>
  )
}

/* ────────────────────────────────────────────────────────────
   List/table view
──────────────────────────────────────────────────────────── */
function EnclosureTable({ rows, branches, onOpen }) {
  const { t } = useTranslation()
  return (
    <div className="overflow-x-auto rounded-2xl border border-cream-200 bg-white">
      <table className="w-full min-w-[940px] text-left text-[13px]">
        <thead className="bg-cream-50 text-[10px] uppercase tracking-wider text-slate-soft">
          <tr>
            {['animalsPage.tableEnclosure', 'ops.branch', 'animalsPage.tableType', 'animalsPage.tableSpecies',
              'animalsPage.tableOccupancy', 'animalsPage.tableHealth', 'animalsPage.tableSize'].map(key =>
              <th key={key} className="px-4 py-3 font-semibold">{t(key)}</th>)}
            <th className="px-4 py-3" />
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => {
            const type = enclosureType(e.type)
            const TypeIcon = type.icon
            return (
              <tr key={e.id} className="border-t border-cream-200 transition-colors hover:bg-cream-50">
                <td className="px-4 py-3 font-semibold text-slate-ink">{e.name}</td>
                <td className="px-4 py-3 text-slate-mid">{branches.find((branch) => branch.id === e.branchId)?.name || '—'}</td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1.5 text-[12px]" style={{ color: type.accent }}>
                    <TypeIcon size={13} /> {animalLabel(t, 'type', type.id)}
                  </span>
                </td>
                <td className="px-4 py-3 text-slate-mid">
                  {animalLabel(t, 'species', e.speciesId)} {e.speciesNote && <span className="text-slate-soft">· {e.speciesNote}</span>}
                </td>
                <td className="w-48 px-4 py-3">
                  {e.occupied} / {e.capacity} · {e.taggedCount} {t('animalsPage.tagged')}
                  <OccupancyBar occupied={e.occupied} capacity={e.capacity} />
                </td>
                <td className="px-4 py-3">
                  <HealthChip row={e} />
                  {e.sickCount > 0 && <p>{t(e.type === 'pond' ? 'animalsPage.affectedBadge' : 'animalsPage.sickBadge', { count: e.sickCount })}</p>}
                  {e.flaggedCount > 0 && <p>{e.flaggedCount} {t('animalsPage.flagged')}</p>}
                </td>
                <td className="px-4 py-3 tabular-nums text-slate-mid">
                  {e.size} {type.sizeUnit}
                </td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => onOpen(e)} aria-label={`Manage ${e.name}`} className="rounded-md p-1.5 text-slate-soft transition hover:bg-cream-100 hover:text-forest-700">
                    <ChevronRight size={14} />
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
