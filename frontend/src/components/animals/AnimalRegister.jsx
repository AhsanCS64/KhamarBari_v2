import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, HeartPulse, MapPin, Plus, Search, Tag } from 'lucide-react'
import { searchAnimals } from '@/services/animalsService'
import { useAuthStore } from '@/store/authStore'
import AnimalProfile from './AnimalProfile'
import AnimalPortrait from './AnimalPortrait'
import { animalLabel, healthStates } from './animalLabels'
import './AnimalRegister.css'

// Leave room for older photos that were saved without a thumbnail.
const pageSize = 8
const initialFilters = { page: 1, health: 'all', enclosureId: 'all', search: '' }

function AnimalCard({ animal, habitat, branch, onOpen, onProfile }) {
  const { t } = useTranslation()
  const health = animal.health || 'healthy'
  const speciesLabel = animalLabel(t, 'species', animal.species)
  const title = animal.name || speciesLabel
  const subtitle = [animal.name && speciesLabel, animal.breed].filter(Boolean).join(' · ')
  const hasPhoto = Boolean(animal.photo)

  return (
    <article className="animal-card" data-health={health}>
      <div className="animal-card-stage" data-photo={hasPhoto || undefined}>
        <AnimalPortrait animal={animal} photo={animal.photo} className="animal-card-portrait" />
        <div className="animal-card-overlay">
          <span className="animal-card-tag">
            <Tag size={12} aria-hidden="true" />
            {animal.tag}
          </span>
          <span className="animal-health" data-health={health}>
            <HeartPulse size={12} aria-hidden="true" />
            {animalLabel(t, 'health', health)}
          </span>
        </div>
      </div>

      <div className="animal-card-body">
        <div className="animal-card-identity">
          <h3>{title}</h3>
          <p>{subtitle || speciesLabel}</p>
        </div>

        <div className="animal-card-location">
          <span className="animal-card-pin" aria-hidden="true">
            <MapPin size={14} />
          </span>
          <div>
            {habitat ? (
              <button type="button" onClick={() => onOpen(habitat)}>{habitat.name}</button>
            ) : (
              <span>{t('animalsPage.noEnclosure')}</span>
            )}
            {branch && <small>{branch}</small>}
          </div>
        </div>
      </div>

      <button
        type="button"
        className="animal-register-button animal-card-action"
        aria-haspopup="dialog"
        aria-label={t('animalsPage.openProfileFor', { tag: animal.tag })}
        onClick={onProfile}
      >
        <span>{t('animalsPage.openProfile')}</span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </article>
  )
}

export default function AnimalRegister({ branchId, habitats, branches, onOpen, onAdd, canEdit, refresh }) {
  const { t, i18n } = useTranslation()
  const a = (key, options) => t('animalsPage.' + key, options)
  const number = value => value.toLocaleString(i18n.language)
  const user = useAuthStore(state => state.user)
  const [text, setText] = useState('')
  const [filters, setFilters] = useState(initialFilters)
  const [selected, setSelected] = useState(null)
  const trigger = useRef(null)
  const searchInput = useRef(null)
  useEffect(() => {
    const timer = setTimeout(() => {
      const search = text.trim()
      setFilters(old => search === old.search ? old : { ...old, search, page: 1 })
    }, 250)
    return () => clearTimeout(timer)
  }, [text])
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['animal-search', user.farmId, user.id, 'register', branchId, filters],
    queryFn: ({ signal }) => searchAnimals({ ...filters, branchId, limit: pageSize, includePortrait: true }, signal),
  })
  const pages = Math.max(1, Math.ceil((data?.total || 0) / pageSize))
  useEffect(() => {
    if (data && filters.page > pages) setFilters(old => ({ ...old, page: pages }))
  }, [data, filters.page, pages])
  const byId = new Map(habitats.map(row => [row.id, row]))
  const branchNames = new Map(branches.map(row => [row.id, row.name]))
  const filtered = text.trim() || filters.health !== 'all' || filters.enclosureId !== 'all'

  function filter(key, value) {
    setFilters(old => ({ ...old, [key]: value, page: 1 }))
  }

  return (
    <section className="animal-register" aria-labelledby="animal-register-heading">
      <header className="animal-register-header">
        <div>
          <h2 id="animal-register-heading">{a('register')}</h2>
          <p role="status">
            {data && (
              <span className="animal-register-count">
                {a('matchingAnimals', { count: data.total, n: number(data.total) })}
              </span>
            )}
          </p>
        </div>
        {onAdd && (
          <button type="button" className="animal-register-button animal-register-primary" onClick={onAdd}>
            <Plus size={17} aria-hidden="true" />
            {a('addAnimal')}
          </button>
        )}
      </header>

      <div className="animal-register-filters">
        <label>
          <span>{a('searchAnimals')}</span>
          <div className="animal-register-search">
            <Search size={16} aria-hidden="true" />
            <input
              ref={searchInput}
              type="search"
              value={text}
              maxLength={120}
              placeholder={a('findTag')}
              onChange={event => setText(event.target.value)}
            />
          </div>
        </label>
        <label>
          <span>{a('tableHealth')}</span>
          <select value={filters.health} onChange={event => filter('health', event.target.value)}>
            <option value="all">{a('allHealth')}</option>
            {healthStates.map(key => <option key={key} value={key}>{animalLabel(t, 'health', key)}</option>)}
          </select>
        </label>
        <label>
          <span>{a('tableEnclosure')}</span>
          <select value={filters.enclosureId} onChange={event => filter('enclosureId', event.target.value)}>
            <option value="all">{a('allHabitats')}</option>
            {habitats.map(row => (
              <option key={row.id} value={row.id}>
                {[row.name, branchNames.get(row.branchId)].filter(Boolean).join(' · ')}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error ? (
        <div className="animal-register-empty" role="alert">
          <p>{error.message}</p>
          <button type="button" className="animal-register-button" onClick={() => refetch()}>{t('overview.retry')}</button>
        </div>
      ) : isPending ? (
        <p className="animal-register-empty" role="status">{t('common.loading')}</p>
      ) : data.total === 0 ? (
        <div className="animal-register-empty">
          <span className="animal-empty-medallion" aria-hidden="true">
            <AnimalPortrait animal={{ species: 'farm', tag: '' }} decorative />
          </span>
          <p>{a(filtered ? 'noMatchingTags' : 'noTags')}</p>
          {filtered && (
            <button
              type="button"
              className="animal-register-button"
              onClick={() => {
                setText('')
                setFilters(initialFilters)
                searchInput.current?.focus()
              }}
            >
              {a('reset')}
            </button>
          )}
        </div>
      ) : (
        <div className="animal-card-grid">
          {data.animals.map((animal, idx) => (
            <div key={animal.id} className="animal-card-slot" style={{ '--card-delay': `${idx * 38}ms` }}>
              <AnimalCard
                animal={animal}
                habitat={byId.get(animal.enclosureId)}
                branch={branchNames.get(animal.branchId)}
                onOpen={onOpen}
                onProfile={event => {
                  trigger.current = event.currentTarget
                  setSelected(animal)
                }}
              />
            </div>
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav className="animal-register-pagination" aria-label={a('register')}>
          <button
            type="button"
            className="animal-register-button"
            disabled={filters.page <= 1}
            onClick={() => setFilters({ ...filters, page: filters.page - 1 })}
          >
            <ChevronLeft size={16} aria-hidden="true" />
            {t('common.prev')}
          </button>
          <span className="animal-page-chip">{number(filters.page)} / {number(pages)}</span>
          <button
            type="button"
            className="animal-register-button"
            disabled={filters.page >= pages}
            onClick={() => setFilters({ ...filters, page: filters.page + 1 })}
          >
            {t('common.next')}
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </nav>
      )}

      {selected && (
        <AnimalProfile
          key={selected.id}
          entry={selected}
          canEdit={canEdit}
          habitat={byId.get(selected.enclosureId)}
          branch={branchNames.get(selected.branchId)}
          onClose={() => setSelected(null)}
          onCloseAutoFocus={event => {
            event.preventDefault()
            const target = trigger.current?.isConnected ? trigger.current : searchInput.current
            target?.focus()
          }}
          onSaved={refresh}
        />
      )}
    </section>
  )
}
