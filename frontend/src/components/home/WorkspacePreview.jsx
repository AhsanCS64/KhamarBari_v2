import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import {
  ArrowRight, ArrowUpRight, ChartNoAxesCombined, Check, ChevronRight, Fence,
  Milk, RotateCcw, ShoppingBasket, Warehouse,
} from 'lucide-react'
import { occupancyPercent } from '@/lib/habitats'
import { PRODUCTION_TYPES, SESSIONS } from '@/lib/productionTypes'
import { INVENTORY_CATEGORIES, UNITS } from '@/lib/inventoryOptions'
import { SALE_ITEM_TYPES } from '@/lib/saleOptions'
import { reportFinance } from '@/lib/reportFinance'
import { farmDate } from '@/lib/farmDates'
import { animalLabel } from '@/components/animals/animalLabels'
import room from '@/assets/enclosure-room.webp'
import line from '@/assets/enclosure-line.webp'
import pond from '@/assets/enclosure-pond.webp'
import './WorkspacePreview.css'

const tools = [
  { id: 'animals', icon: Fence, title: 'animalsPage.title' },
  { id: 'production', icon: Milk, title: 'production.add' },
  { id: 'inventory', icon: Warehouse, title: 'inventory.addItem' },
  { id: 'sales', icon: ShoppingBasket, title: 'sales.add' },
  { id: 'reports', icon: ChartNoAxesCombined, title: 'reports.profitLoss' },
]
const habitats = { room, line, pond }
const initial = {
  habitat: 'line', capacity: '', occupied: '',
  production: 'milk', produced: '', session: 'morning',
  category: 'feed', unit: 'kg', stock: '', threshold: '',
  product: 'milk', sold: '', price: '', costs: '', utilities: '', payroll: '',
}

function Amount({ label, value, onChange, whole, unit }) {
  return <label>{label}{unit && ' (' + unit + ')'}
    <input type="number" inputMode={whole ? 'numeric' : 'decimal'} placeholder="0"
      min="0" step={whole ? 1 : 'any'} value={value}
      onChange={event => {
        const input = event.target
        if (input.validity.valid && input.valueAsNumber <= Number.MAX_SAFE_INTEGER) onChange(input.value)
        else if (!input.value) onChange('')
      }}/>
  </label>
}

function Choice({ label, options, value, onChange }) {
  const { i18n } = useTranslation()
  return <label>{label}
    <select value={value} onChange={event => onChange(event.target.value)}>
      {options.map(row => typeof row === 'string'
        ? <option key={row}>{row}</option>
        : <option key={row.id} value={row.id}>{i18n.language === 'bn' ? row.labelBn : row.label}</option>)}
    </select>
  </label>
}

function Result({ label, children, warning = false }) {
  return <div className="tour-result" role="status" data-warning={warning}>
    <span>{label}</span><strong>{children}</strong>
  </div>
}

function ToolPreview({ id, data, update, open }) {
  const { t, i18n } = useTranslation()
  const field = key => ({ value: data[key], onChange: value => update({ [key]: value }) })
  const format = number => Number(number).toLocaleString(i18n.language, { maximumFractionDigits: 2 })
  const money = number => '৳' + format(number)
  const jump = (target, values) => <button className="tour-next" onClick={() => {
    if (values) update(values)
    open(target)
  }}>{t('publicSite.preview.' + target + 'Link')} <ArrowRight size={16}/></button>

  if (id === 'animals') {
    const filled = Number(data.capacity) > 0 && data.occupied !== ''
    const over = Number(data.occupied) > Number(data.capacity)
    return <>
      <div className="tour-habitats" role="group" aria-label={t('animalsPage.modalType')}>
        {Object.entries(habitats).map(([type, src]) =>
          <button key={type} aria-pressed={type === data.habitat}
            onClick={() => update({ habitat: type, capacity: '', occupied: '' })}>
            <img src={src} alt=""/>
            {animalLabel(t, 'type', type)}
            {type === data.habitat && <Check size={17}/>}
          </button>)}
      </div>
      <p className="tour-hint">{animalLabel(t, 'type', data.habitat + 'Hint')}</p>
      <div className="tour-fields">
        <Amount label={animalLabel(t, 'modalCapacity', data.habitat)} {...field('capacity')} whole/>
        <Amount label={t('animalsPage.occupancy')} {...field('occupied')} whole/>
      </div>
      <Result label={t('overview.occupancy')} warning={filled && over}>
        {!filled ? '—' : over ? t('publicSite.preview.over') : format(occupancyPercent(data)) + '%'}
      </Result>
    </>
  }

  if (id === 'production') {
    const type = PRODUCTION_TYPES.find(row => row.id === data.production)
    return <>
      <div className="tour-fields">
        <Choice label={t('production.type')} options={PRODUCTION_TYPES} value={type.id}
          onChange={production => update({ production, produced: '' })}/>
        <Amount label={t('production.quantity')} unit={type.unit} whole={['head', 'pcs'].includes(type.unit)} {...field('produced')}/>
        {type.hasSession && <Choice label={t('production.session')} options={SESSIONS} {...field('session')}/>}
      </div>
      <Result label={i18n.language === 'bn' ? type.labelBn : type.label}>
        {data.produced === '' ? '—' : format(data.produced) + ' ' + type.unit}
      </Result>
      {type.hasSession && jump('sales', { product: type.id, sold: data.produced, price: '' })}
    </>
  }

  if (id === 'inventory') {
    const low = Number(data.stock) <= Number(data.threshold)
    return <>
      <div className="tour-fields">
        <Choice label={t('inventory.category')} options={INVENTORY_CATEGORIES} {...field('category')}/>
        <Choice label={t('inventory.unit')} options={UNITS} {...field('unit')}/>
        <Amount label={t('inventory.quantity')} {...field('stock')}/>
        <Amount label={t('inventory.minThreshold')} {...field('threshold')}/>
      </div>
      <Result label={t('inventory.current')} warning={low && data.stock !== ''}>
        {data.stock === '' ? '—' : (low ? t('inventory.lowStock') + ' · ' : '') + format(data.stock) + ' ' + data.unit}
      </Result>
    </>
  }

  const total = Number(data.sold) * Number(data.price)
  const hasSale = data.sold !== '' && data.price !== ''
  if (id === 'sales') {
    const item = SALE_ITEM_TYPES.find(row => row.id === data.product)
    return <>
      <div className="tour-fields">
        <Choice label={t('sales.itemType')} options={SALE_ITEM_TYPES} value={item.id}
          onChange={product => update({ product, sold: '', price: '' })}/>
        <Amount label={t('sales.quantity')} unit={item.unit} whole={['head', 'pcs'].includes(item.unit)} {...field('sold')}/>
        <Amount label={t('sales.unitPrice')} unit="৳" {...field('price')}/>
      </div>
      <Result label={t('sales.total')}>{hasSale ? money(total) : '—'}</Result>
      {jump('reports')}
    </>
  }

  const date = farmDate()
  const { totals } = reportFinance({
    sales: [{ date, total }], expenses: [{ date, amount: data.costs }],
    utilities: [{ paidDate: date, amount: data.utilities }],
    payments: [{ date, amount: data.payroll, type: 'salary' }],
  })
  return <>
    <div className="tour-fields">
      <button className="tour-revenue" onClick={() => open('sales')}>
        {t('reports.revenue')} <strong>{hasSale ? money(total) : t('sales.add')} <ArrowUpRight size={15}/></strong>
      </button>
      <Amount label={t('reports.expenses')} unit="৳" {...field('costs')}/>
      <Amount label={t('reports.utilities')} unit="৳" {...field('utilities')}/>
      <Amount label={t('reports.workerPayments')} unit="৳" {...field('payroll')}/>
    </div>
    <Result label={t('reports.netProfit')} warning={totals.profit < 0}>
      {hasSale || data.costs || data.utilities || data.payroll ? money(totals.profit) : '—'}
    </Result>
  </>
}

export default function WorkspacePreview() {
  const { t } = useTranslation()
  const [active, setActive] = useState('animals')
  const [data, setData] = useState(initial)
  const tool = tools.find(item => item.id === active)
  const copy = key => t('publicSite.preview.' + key)
  return <section id="features" className="farm-tour" aria-labelledby="tour-title">
    <div className="tour-heading">
      <h2 id="tour-title">{copy('title')}</h2>
      <p>{copy('intro')}</p>
    </div>
    <div className="tour-window">
      <div className="tour-sidebar" role="group" aria-label={copy('title')}>
        {tools.map(({ id, icon: Icon }) =>
          <button key={id} aria-pressed={id === active} aria-controls="farm-preview" onClick={() => setActive(id)}>
            <Icon size={20}/>{t('sidebar.' + id)}<ChevronRight size={16}/>
          </button>)}
      </div>
      <div id="farm-preview" className="tour-screen" data-tool={active}>
        <header>
          <span><tool.icon size={17}/>{t('sidebar.' + active)}</span>
          <button onClick={() => setData(initial)}><RotateCcw size={14}/>{copy('reset')}</button>
        </header>
        <div className="tour-body" key={active}>
          <div className="tour-copy">
            <h3>{t(tool.title)}</h3>
            <p>{copy(active)}</p>
            {active !== 'animals' && <div className="tour-art" aria-hidden="true"/>}
          </div>
          <ToolPreview id={active} data={data} update={patch => setData(prev => ({ ...prev, ...patch }))} open={setActive}/>
        </div>
      </div>
    </div>
    <div className="tour-links">
      <Link to="/about">{t('publicSite.team')} <ArrowUpRight size={16}/></Link>
      <Link className="field-primary" to="/signup">{t('publicSite.createFarm')} <ArrowRight size={17}/></Link>
    </div>
  </section>
}
