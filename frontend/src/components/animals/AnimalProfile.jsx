import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Camera, HeartPulse, ImagePlus, Images, Maximize2, Pencil, Tag, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useAuthStore } from '@/store/authStore'
import { addAnimalPhoto, deleteAnimalPhoto, getAnimal, updateAnimal } from '@/services/animalsService'
import AnimalPortrait from './AnimalPortrait'
import { animalLabel, healthStates } from './animalLabels'

const photoTypes = ['image/jpeg', 'image/png', 'image/webp']
const maxPhotos = 8
const maxFileSize = 20 * 1024 * 1024
const maxUploadLength = 'data:image/jpeg;base64,'.length + 4 * Math.floor(320 * 1024 / 3)

function cardThumbnail(source) {
  const size = Math.min(source.width, source.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = Math.min(size, 224)
  canvas.getContext('2d').drawImage(source,
    (source.width - size) / 2, (source.height - size) / 2, size, size,
    0, 0, canvas.width, canvas.height)
  const thumbnail = canvas.toDataURL('image/jpeg', 0.8)
  return thumbnail.length <= 4 * Math.floor(32 * 1024 / 3) ? thumbnail : undefined
}

async function preparePhoto(file, kind) {
  const url = URL.createObjectURL(file)
  try {
    const source = new Image()
    source.src = url
    await source.decode()
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { alpha: false })
    for (const size of [1400, 1000, 720]) {
      const scale = Math.min(1, size / Math.max(source.naturalWidth, source.naturalHeight))
      canvas.width = Math.max(1, Math.round(source.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(source.naturalHeight * scale))
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(source, 0, 0, canvas.width, canvas.height)
      const jpeg = canvas.toDataURL('image/jpeg', 0.84)
      if (jpeg.startsWith('data:image/jpeg;base64,') && jpeg.length <= maxUploadLength) {
        return { image: jpeg, thumbnail: kind === 'general' ? cardThumbnail(canvas) : undefined }
      }
    }
    throw new Error('Image exceeds upload limit')
  } finally {
    URL.revokeObjectURL(url)
  }
}

function PhotoForm({ kind, onAdd, onCancel, saving, error }) {
  const { t } = useTranslation()
  const a = key => t('animalProfile.' + key)
  const [fileError, setFileError] = useState('')
  const input = useRef(null)
  useEffect(() => { input.current?.focus() }, [])

  function submit(event) {
    event.preventDefault()
    setFileError('')
    const data = new FormData(event.currentTarget)
    const file = data.get('image')
    if (!file.size || !photoTypes.includes(file.type) || file.size > maxFileSize) {
      setFileError(a('invalidFile'))
      return
    }
    onAdd({ file, kind, note: data.get('note') })
  }

  return <form className="animal-profile-form" onSubmit={submit}>
    <label>{a('chooseFile')}
      <input ref={input} type="file" name="image" accept={photoTypes.join(',')} required />
    </label>
    <label>{a(kind === 'health' ? 'healthNote' : 'photoNote')}
      <textarea name="note" rows={2} maxLength={300} placeholder={a(kind === 'health' ? 'healthPlaceholder' : 'photoPlaceholder')} />
    </label>
    {(fileError || error) && <p className="animal-profile-error" role="alert">{fileError || error}</p>}
    <div className="animal-profile-actions">
      <button type="button" className="animal-register-button" onClick={onCancel} disabled={saving}>{t('common.cancel')}</button>
      <button className="animal-register-button animal-register-primary" disabled={saving}>
        <ImagePlus size={16} aria-hidden="true" />{saving ? a('uploading') : a('savePhoto')}
      </button>
    </div>
  </form>
}

function DetailsForm({ animal, onSave, onCancel, saving, error }) {
  const { t } = useTranslation()
  const name = useRef(null)
  useEffect(() => { name.current?.focus() }, [])
  return <form className="animal-profile-form" onSubmit={event => {
    event.preventDefault()
    onSave(Object.fromEntries(new FormData(event.currentTarget)))
  }}>
    <div className="animal-profile-details">
      {['name', 'breed'].map(key => <label key={key}>{t('animalsPage.' + key)}
        <input ref={key === 'name' ? name : undefined} name={key} defaultValue={animal[key]} maxLength={120} />
      </label>)}
      <label>{t('animalsPage.tableHealth')}
        <select name="health" defaultValue={animal.health || 'healthy'}>
          {healthStates.map(key => <option key={key} value={key}>{animalLabel(t, 'health', key)}</option>)}
        </select>
      </label>
    </div>
    <label>{t('animalProfile.notes')}<textarea name="notes" rows={3} defaultValue={animal.notes} /></label>
    {error && <p className="animal-profile-error" role="alert">{error}</p>}
    <div className="animal-profile-actions">
      <button type="button" className="animal-register-button" disabled={saving} onClick={onCancel}>{t('common.cancel')}</button>
      <button className="animal-register-button animal-register-primary" disabled={saving}>
        {saving ? t('common.loading') : t('common.save')}
      </button>
    </div>
  </form>
}

export default function AnimalProfile({ entry, habitat, branch, canEdit, onClose, onCloseAutoFocus, onSaved }) {
  const { t, i18n } = useTranslation()
  const a = (key, options) => t('animalProfile.' + key, options)
  const user = useAuthStore(state => state.user)
  const client = useQueryClient()
  const queryKey = ['animal-profile', user.farmId, user.id, entry.id]
  const query = useQuery({ queryKey, queryFn: ({ signal }) => getAnimal(entry.id, signal) })
  const [kind, setKind] = useState('general')
  const [uploading, setUploading] = useState(false)
  const [editing, setEditing] = useState(false)
  const [preview, setPreview] = useState(null)
  const [confirming, setConfirming] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const editButton = useRef(null)
  const addButton = useRef(null)
  const previewButton = useRef(null)
  const galleryHeading = useRef(null)
  const animal = query.data || entry
  const health = animal.health || 'healthy'
  const photos = animal.photos || []
  const visiblePhotos = photos.filter(photo => photo.kind === kind)
  const cover = photos.find(photo => photo.kind === 'general')?.image || animal.photo
  const gallery = kind === 'general' ? 'generalPhotos' : 'healthPhotos'
  const GalleryIcon = kind === 'general' ? Images : HeartPulse
  const date = (value, options) => new Date(value).toLocaleDateString(i18n.language, { dateStyle: 'medium', ...options })

  function closeEdit() {
    setEditing(false)
    requestAnimationFrame(() => editButton.current?.focus())
  }

  function closeUpload() {
    setUploading(false)
    requestAnimationFrame(() => (addButton.current || galleryHeading.current)?.focus())
  }

  function refreshPhotos(photoKind) {
    client.invalidateQueries({ queryKey })
    if (photoKind === 'general') {
      return client.invalidateQueries({ queryKey: ['animal-search', user.farmId, user.id, 'register'] })
    }
  }

  const edit = useMutation({
    mutationFn: async patch => {
      const { data, error } = await updateAnimal(entry.id, patch)
      if (error) throw new Error(error)
      return data
    },
    onSuccess(updated) {
      client.setQueryData(queryKey, current => ({ ...current, ...updated, photos: current?.photos }))
      closeEdit()
      setAnnouncement(a('detailsSaved'))
      onSaved()
    },
  })
  const upload = useMutation({
    mutationFn: async ({ file, ...fields }) => {
      let prepared
      try { prepared = await preparePhoto(file, fields.kind) } catch { throw new Error(a('unreadableFile')) }
      return addAnimalPhoto(entry.id, { ...fields, ...prepared })
    },
    onSuccess(photo) {
      client.setQueryData(queryKey, current => ({ ...current, photos: [photo, ...(current?.photos || [])] }))
      closeUpload()
      setAnnouncement(a('photoAdded'))
    },
    onSettled(_result, _error, input) { return refreshPhotos(input.kind) },
  })
  const remove = useMutation({
    mutationFn: photo => deleteAnimalPhoto(entry.id, photo.id),
    onSuccess(_result, removed) {
      client.setQueryData(queryKey, current => ({ ...current, photos: (current?.photos || []).filter(photo => photo.id !== removed.id) }))
      setPreview(null)
      setConfirming(false)
      setAnnouncement(a('photoRemoved'))
    },
    onSettled(_result, _error, removed) { return refreshPhotos(removed.kind) },
  })
  const busy = edit.isPending || upload.isPending || remove.isPending

  function openPreview(photo, button) {
    previewButton.current = button
    setConfirming(false)
    remove.reset()
    setPreview(photo)
  }

  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose() }}>
    <DialogContent className="animal-profile" onCloseAutoFocus={onCloseAutoFocus}>
      <DialogHeader className="animal-profile-header">
        <div className="animal-profile-cover">
          <AnimalPortrait animal={animal} photo={cover} />
        </div>
        <div className="animal-profile-identity">
          {animal.name && <span><Tag size={13} aria-hidden="true" />{animal.tag}</span>}
          <DialogTitle>{animal.name || animal.tag}</DialogTitle>
          <DialogDescription>{[animalLabel(t, 'species', animal.species), animal.breed].filter(Boolean).join(' · ')}</DialogDescription>
          <span className="animal-health" data-health={health}>
            <HeartPulse size={14} aria-hidden="true" />{animalLabel(t, 'health', health)}
          </span>
        </div>
      </DialogHeader>
      <div className="animal-profile-body">
        <span className="sr-only" role="status">{announcement}</span>
        {query.isPending ? <p role="status">{t('common.loading')}</p> : query.error ? <div role="alert" className="animal-profile-error">
          {query.error.message}{' '}
          <button type="button" className="animal-register-button" onClick={() => query.refetch()}>{t('overview.retry')}</button>
        </div> : <>
          <section className="animal-profile-section">
            <div className="animal-profile-section-header">
              <h3>{a('details')}</h3>
              {canEdit && !editing && <button ref={editButton} className="animal-register-button" onClick={() => {
                edit.reset()
                setEditing(true)
              }}><Pencil size={15} aria-hidden="true" />{t('animalsPage.editTag')}</button>}
            </div>
            {editing ? <DetailsForm animal={animal} onSave={edit.mutate} saving={edit.isPending} error={edit.error?.message}
              onCancel={closeEdit} /> : <>
              <dl className="animal-profile-details">
                {[
                  [t('animalsPage.tableEnclosure'), habitat?.name || t('animalsPage.noEnclosure')],
                  [t('ops.branch'), branch],
                  [a('weight'), animal.weight > 0 && a('weightKg', { n: animal.weight.toLocaleString(i18n.language) })],
                  [a('birthDate'), animal.dob && date(animal.dob, { timeZone: 'UTC' })],
                ].filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
              </dl>
              {animal.notes && <div className="animal-profile-notes"><strong>{a('notes')}</strong><p>{animal.notes}</p></div>}
            </>}
          </section>
          <section className="animal-profile-section animal-profile-gallery" aria-labelledby="animal-gallery-heading">
            <div className="animal-profile-section-header">
              <h3 id="animal-gallery-heading" ref={galleryHeading} tabIndex={-1}>{a('photos')}</h3>
              {canEdit && photos.length < maxPhotos && !uploading && <button ref={addButton} className="animal-register-button animal-register-primary"
                onClick={() => { upload.reset(); setUploading(true) }}>
                <ImagePlus size={17} aria-hidden="true" />{a(kind === 'general' ? 'addPhoto' : 'addHealthPhoto')}
              </button>}
            </div>
            <div className="animal-gallery-tabs" aria-label={a('photos')} role="group">
              {[['general', 'generalPhotos', Camera], ['health', 'healthPhotos', HeartPulse]].map(([key, label, Icon]) =>
                <button key={key} type="button" aria-pressed={kind === key} disabled={upload.isPending} onClick={() => {
                  if (kind === key) return
                  setKind(key)
                  upload.reset()
                }}>
                  <Icon size={16} aria-hidden="true" />{a(label)}
                  <span>{photos.filter(photo => photo.kind === key).length.toLocaleString(i18n.language)}</span>
                </button>)}
            </div>
            {canEdit && photos.length >= maxPhotos && <p className="animal-gallery-limit">{a('photoLimit')}</p>}
            {uploading && <PhotoForm key={kind} kind={kind} onAdd={upload.mutate} onCancel={closeUpload}
              saving={upload.isPending} error={upload.error?.message} />}
            {visiblePhotos.length ? <ul className="animal-gallery-grid">
              {visiblePhotos.map((photo, index) => <li key={photo.id}>
                <button type="button" onClick={event => openPreview(photo, event.currentTarget)} aria-haspopup="dialog"
                  aria-label={a('viewPhoto', { category: a(gallery), n: (index + 1).toLocaleString(i18n.language) })}>
                  <img src={photo.image} loading="lazy" alt="" /><Maximize2 size={15} aria-hidden="true" />
                </button>
                {photo.note && <p>{photo.note}</p>}
                <time dateTime={photo.addedAt}>{date(photo.addedAt)}</time>
              </li>)}
            </ul> : !uploading && <div className="animal-gallery-empty">
              <GalleryIcon size={24} aria-hidden="true" />
              <p>{a(kind === 'general' ? 'emptyGeneral' : 'emptyHealth')}</p>
            </div>}
          </section>
        </>}
      </div>
    </DialogContent>
    {preview && <Dialog open onOpenChange={open => { if (!open && !remove.isPending) setPreview(null) }}>
      <DialogContent className="animal-photo-preview" aria-describedby={undefined} onCloseAutoFocus={event => {
        event.preventDefault()
        const target = previewButton.current?.isConnected ? previewButton.current : galleryHeading.current
        target?.focus()
      }}>
        <DialogHeader><DialogTitle>{a(gallery)} · {animal.tag}</DialogTitle></DialogHeader>
        <img src={preview.image} alt={a(kind === 'general' ? 'animalPhotoFor' : 'healthPhotoFor', { tag: animal.tag })} />
        {preview.note && <p>{preview.note}</p>}
        <time dateTime={preview.addedAt}>{date(preview.addedAt)}</time>
        {canEdit && <div className="animal-photo-preview-actions">
          {confirming && <p role="status">{a('confirmRemove')}</p>}
          {remove.error && <p role="alert" className="animal-profile-error">{remove.error.message}</p>}
          <div className="animal-profile-actions">
            {confirming && <button className="animal-register-button" disabled={remove.isPending}
              onClick={() => { setConfirming(false); remove.reset() }}>{t('common.cancel')}</button>}
            <button className="animal-register-button animal-photo-remove" disabled={remove.isPending}
              onClick={() => confirming ? remove.mutate(preview) : setConfirming(true)}>
              <Trash2 size={16} aria-hidden="true" />{a('removePhoto')}
            </button>
          </div>
        </div>}
      </DialogContent>
    </Dialog>}
  </Dialog>
}
