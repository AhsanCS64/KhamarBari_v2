import { useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { createAnimal } from '@/services/animalsService'
import { useAuthStore } from '@/store/authStore'

export default function AddAnimalModal({ open, onOpenChange, enclosure, onSaved }) {
  const farm = useAuthStore((s) => s.farm)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    tag: '', name: '', alreadyCounted: false, breed: '', gender: 'unknown', health: 'healthy',
    dob: '', purchaseDate: '', purchasePrice: '', weight: '', source: '', notes: ''
  })
  const tags = form.tag.split(/[,\n]/).map(tag => tag.trim()).filter(Boolean)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting) return
    if (!tags.length || tags.length > 100 || new Set(tags).size !== tags.length) {
      setError('Enter up to 100 distinct tags, one for each animal.')
      return
    }
    setSubmitting(true)
    setError('')
    const { error } = await createAnimal({
        tag: tags[0], tags, alreadyCounted: form.alreadyCounted,
        name: tags.length === 1 ? form.name.trim() : undefined,
        species: enclosure.speciesId,
        breed: form.breed,
        gender: form.gender,
        health: form.health,
        source: form.source,
        notes: form.notes,
        weight: form.weight === '' ? undefined : Number(form.weight),
        purchasePrice: form.purchasePrice === '' ? undefined : Number(form.purchasePrice),
        dob: form.dob || undefined,
        purchaseDate: form.purchaseDate || undefined,
        enclosureId: enclosure.id,
        branchId: enclosure.branchId,
        farmId: farm.id || farm._id,
      })
      if (error) {
        setError(error)
        setSubmitting(false)
        return
      }

    setSubmitting(false)
    onOpenChange(false)
    onSaved?.()
  }

  if (!enclosure) return null

  return (
    <Dialog open={open} onOpenChange={next => { if (!submitting) onOpenChange(next) }}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add Animals to {enclosure.name}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <div className="text-red-600 text-sm bg-red-50 p-2 rounded">{error}</div>}
          
          <div>
            <Label>Species</Label>
            <p>{enclosure.speciesId}</p>
          </div>
          <label className="flex gap-2 items-center text-sm">
            <input type="checkbox" checked={form.alreadyCounted} onChange={e => setForm({ ...form, alreadyCounted: e.target.checked })} />
            These animals are already included in the habitat headcount
          </label>
          <div>
            <div>
              <Label>GENDER</Label>
              <Select value={form.gender} onValueChange={(v) => setForm({ ...form, gender: v })}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="unknown">Unknown</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                  <SelectItem value="male">Male</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label>Individual tags (one per line or separated by commas)</Label>
            <textarea rows={2} aria-label="Individual animal tags" placeholder="C-100, C-101" value={form.tag} onChange={(e) => setForm({ ...form, tag: e.target.value })} className="mt-1.5 w-full rounded-lg border p-2" required />
          </div>
          {tags.length === 1 && <Label className="block">Animal name (optional)
            <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="mt-1.5" />
          </Label>}

          <div>
            <Label>Breed / Variety</Label>
            <Input value={form.breed} onChange={(e) => setForm({ ...form, breed: e.target.value })} className="mt-1.5" />
          </div>

          <div>
            <Label>Average Weight (kg)</Label>
            <Input type="number" min="0" step="any" value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })} className="mt-1.5" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Date of Birth</Label>
              <Input type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} className="mt-1.5" />
            </div>
            <div>
              <Label>Purchase Date</Label>
              <Input type="date" value={form.purchaseDate} onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })} className="mt-1.5" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Purchase Price (৳)</Label>
              <Input type="number" min="0" step="0.01" value={form.purchasePrice} onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })} className="mt-1.5" />
            </div>
            <div>
              <Label>Health</Label>
              <Select value={form.health} onValueChange={(v) => setForm({ ...form, health: v })}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="healthy">Healthy</SelectItem>
                  <SelectItem value="watch">Needs observation</SelectItem>
                  <SelectItem value="treatment">Under treatment</SelectItem>
                  <SelectItem value="quarantine">Quarantine</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label>Source / Notes</Label>
            <Input value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} placeholder="Farm-bred, purchased, donated…" className="mt-1.5" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={submitting} onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Saving...' : 'Add Animals'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
