import { useEffect, useId, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { searchAnimals } from '@/services/animalsService'
import { useAuthStore } from '@/store/authStore'

const PAGE_SIZE = 10

export default function AnimalSearch({ branchId, enclosureId, activity, selected, onSelect, autoSelect = false }) {
  const { t } = useTranslation()
  const id = useId()
  const farmId = useAuthStore(state => state.farm?.id)
  const userId = useAuthStore(state => state.user?.id)
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(1)
  const autoPending = useRef(autoSelect)
  const ready = term === search.trim()

  useEffect(() => {
    const timer = window.setTimeout(() => setTerm(search.trim()), 220)
    return () => window.clearTimeout(timer)
  }, [search])

  const query = useQuery({
    queryKey: ['animal-search', farmId, userId, branchId, enclosureId, activity, term, page],
    queryFn: ({ signal }) => searchAnimals({ branchId, enclosureId, activity, search: term, page, limit: PAGE_SIZE }, signal),
    enabled: Boolean(farmId) && ready,
    refetchOnWindowFocus: false,
  })
  const { data, isFetching } = query

  useEffect(() => {
    if (!autoPending.current || !ready || isFetching || !data) return
    autoPending.current = false
    if (data.total === 1 && !selected?.id) onSelect(data.animals[0])
  }, [data, isFetching, onSelect, ready, selected?.id])

  const choose = animal => {
    autoPending.current = false
    onSelect(animal)
  }

  return (
    <div className="space-y-2">
      {onSelect && selected?.id && (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm">
          <span className="min-w-0 break-words font-medium">{selected.tag || selected.id}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => choose(null)}>
            {t('animalPicker.clear')}
          </Button>
        </div>
      )}
      <label htmlFor={id} className="text-sm font-medium">{t('animalPicker.search')}</label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-forest-600" aria-hidden="true" />
        <Input id={id} type="search" autoComplete="off" maxLength={120} className="pl-9"
          placeholder={t('animalPicker.placeholder')} value={search} onChange={event => {
            autoPending.current = false
            setSearch(event.target.value)
            setPage(1)
          }} />
      </div>
      <div aria-live="polite" className="text-xs text-forest-700">
        {!ready || isFetching ? t('common.loading') : query.error ? query.error.message
          : data?.total ? t('animalPicker.matches', { count: data.total }) : t('animalPicker.empty')}
        {query.isError && <Button type="button" variant="outline" size="sm" onClick={() => query.refetch()} className="ml-2">
          {t('overview.retry')}
        </Button>}
      </div>
      {ready && data?.animals.length > 0 && (
        <ul className="max-h-44 divide-y divide-forest-50 overflow-y-auto rounded-lg border border-forest-100 bg-white">
          {data.animals.map(animal => {
            const content = <><strong>{animal.tag}</strong>{animal.name && <span> · {animal.name}</span>}
              <span className="ml-2 text-xs text-forest-700/80">{animal.species}{!onSelect && animal.health ? ` · ${animal.health}` : ''}</span></>
            return <li key={animal.id}>
              {onSelect ? <button type="button" aria-pressed={selected?.id === animal.id}
                className="w-full break-words px-3 py-2 text-left text-sm hover:bg-emerald-50 focus-visible:bg-emerald-50 aria-pressed:bg-emerald-100"
                onClick={() => choose(animal)}>{content}</button> : <div className="px-3 py-2 text-sm">{content}</div>}
            </li>
          })}
        </ul>
      )}
      {ready && data?.total > PAGE_SIZE && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span>{t('common.page')} {page} / {Math.ceil(data.total / PAGE_SIZE)}</span>
          <div className="flex gap-1">
            <Button type="button" size="sm" variant="outline" disabled={isFetching || page <= 1} onClick={() => setPage(page - 1)}>{t('common.prev')}</Button>
            <Button type="button" size="sm" variant="outline" disabled={isFetching || page * PAGE_SIZE >= data.total} onClick={() => setPage(page + 1)}>{t('common.next')}</Button>
          </div>
        </div>
      )}
    </div>
  )
}
