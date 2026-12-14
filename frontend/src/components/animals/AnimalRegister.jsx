import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Pencil, Tag } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { searchAnimals, updateAnimal } from '@/services/animalsService'
import { useAuthStore } from '@/store/authStore'

const pageSize = 12
const healthStates = ['healthy', 'watch', 'treatment', 'quarantine']
export function animalLabel(t, group, key) {
  const name = key.charAt(0).toUpperCase() + key.slice(1)
  return t('animalsPage.' + group + name, { defaultValue: name })
}

function EditTag({ animal, close, refresh }) {
  const { t } = useTranslation()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function save(event) {
    event.preventDefault()
    if (saving) return
    const patch = Object.fromEntries(new FormData(event.currentTarget))
    setSaving(true)
    const result = await updateAnimal(animal.id, patch)
    setSaving(false)
    if (result.error) return setError(result.error)
    refresh()
    close()
  }
  return <Dialog open onOpenChange={open => { if (!saving && !open) close() }}>
    <DialogContent>
      <DialogHeader><DialogTitle>{t('animalsPage.editTag')} · {animal.tag}</DialogTitle></DialogHeader>
      <form className="animal-edit" onSubmit={save}>
        {['name', 'breed'].map(key => <label key={key}>{t('animalsPage.' + key)}
          <input name={key} defaultValue={animal[key]} maxLength={120} />
        </label>)}
        <label>{t('animalsPage.tableHealth')}
          <select name="health" defaultValue={animal.health}>
            {healthStates.map(key => <option key={key} value={key}>{animalLabel(t, 'health', key)}</option>)}
          </select>
        </label>
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={saving} onClick={close}>{t('common.cancel')}</Button>
          <Button disabled={saving}>{t('common.save')}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
}

export default function AnimalRegister({ branchId, habitats, branches, onOpen, canEdit, refresh }) {
  const { t } = useTranslation()
  const user = useAuthStore(state => state.user)
  const [text, setText] = useState('')
  const [filters, setFilters] = useState({ page: 1, health: 'all', enclosureId: 'all', search: '' })
  const [editing, setEditing] = useState(null)
  useEffect(() => {
    const timer = setTimeout(() => setFilters(old => ({ ...old, search: text.trim(), page: 1 })), 250)
    return () => clearTimeout(timer)
  }, [text])
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['animal-search', user.farmId, user.id, 'register', branchId, filters],
    queryFn: ({ signal }) => searchAnimals({ ...filters, branchId, limit: pageSize }, signal),
  })
  const pages = Math.max(1, Math.ceil((data?.total || 0) / pageSize))
  useEffect(() => {
    if (data && filters.page > pages) setFilters(old => ({ ...old, page: pages }))
  }, [data, filters.page, pages])
  const byId = new Map(habitats.map(e => [e.id, e]))
  const branchNames = new Map(branches.map(b => [b.id, b.name]))
  return <section className="animal-panel">
    <div className="animal-tools">
      <input type="search" value={text} maxLength={120} placeholder={t('animalsPage.findTag')}
        aria-label={t('animalsPage.findTag')} onChange={e => setText(e.target.value)} />
      <select aria-label={t('animalsPage.tableHealth')} value={filters.health}
        onChange={e => setFilters({ ...filters, health: e.target.value, page: 1 })}>
        <option value="all">{t('animalsPage.allHealth')}</option>
        {healthStates.map(key => <option key={key} value={key}>{animalLabel(t, 'health', key)}</option>)}
      </select>
      <select aria-label={t('animalsPage.tableEnclosure')} value={filters.enclosureId}
        onChange={e => setFilters({ ...filters, enclosureId: e.target.value, page: 1 })}>
        <option value="all">{t('animalsPage.allHabitats')}</option>
        {habitats.map(e => <option key={e.id} value={e.id}>{e.name} · {branchNames.get(e.branchId)}</option>)}
      </select>
    </div>
    {error ? <p role="alert">{error.message} <Button onClick={() => refetch()}>{t('overview.retry')}</Button></p>
      : isPending ? <p role="status">{t('common.loading')}</p> : <>
        <p className="animal-caption" role="status">{t('animalsPage.register')} · {data.total}</p>
        {data.total === 0 && <p>{t('animalsPage.noTags')}</p>}
        {data.animals.map(animal => {
          const habitat = byId.get(animal.enclosureId)
          return <div key={animal.id} className="animal-row">
            <div><strong><Tag size={15} />{animal.tag}</strong>{animal.name}</div>
            <div>{animalLabel(t, 'species', animal.species)}<small>{animal.breed}</small></div>
            <div>{habitat && <button onClick={() => onOpen(habitat)}>{habitat.name}</button>}
              <small>{branchNames.get(animal.branchId) || '—'}</small></div>
            <span className={animal.health === 'healthy' ? 'text-forest-600' : 'text-amber-800'}>{animalLabel(t, 'health', animal.health || 'healthy')}</span>
            {canEdit && <button className="animal-edit-button" aria-label={t('animalsPage.editTag') + ' ' + animal.tag}
              onClick={() => setEditing(animal)}><Pencil size={16} /></button>}
          </div>
        })}
        {pages > 1 && <div className="mt-4 flex items-center justify-center gap-3">
          <Button variant="outline" disabled={filters.page === 1} onClick={() => setFilters({ ...filters, page: filters.page - 1 })}>{t('common.prev')}</Button>
          {filters.page} / {pages}
          <Button variant="outline" disabled={filters.page >= pages} onClick={() => setFilters({ ...filters, page: filters.page + 1 })}>{t('common.next')}</Button>
        </div>}
      </>}
    {editing && <EditTag animal={editing} close={() => setEditing(null)} refresh={refresh} />}
  </section>
}
