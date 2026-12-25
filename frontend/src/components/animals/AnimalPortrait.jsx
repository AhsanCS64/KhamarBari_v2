import { useState } from 'react'
import { useTranslation } from 'react-i18next'

// Tile order in animal-portraits.webp, left to right and top to bottom.
const tiles = [
  'cow', 'sheep', 'goat', 'buffalo', 'pig',
  'chicken', 'duck', 'goose', 'turkey', 'quail',
  'pigeon', 'rabbit', 'fish', 'tilapia', 'carp',
  'catfish', 'shrimp', 'prawn', 'crab', 'farm',
]
const columns = 5
const rows = tiles.length / columns

export default function AnimalPortrait({ animal, photo }) {
  const { t } = useTranslation()
  const [failed, setFailed] = useState(null)
  if (photo && failed !== photo) {
    return <img className="animal-portrait" src={photo} alt={t('animalProfile.animalPhotoFor', { tag: animal.tag })}
      onError={() => setFailed(photo)} />
  }

  const index = tiles.indexOf(animal.species?.trim().toLowerCase())
  const tile = index < 0 ? tiles.length - 1 : index
  const x = (tile % columns) * 100 / (columns - 1)
  const y = Math.floor(tile / columns) * 100 / (rows - 1)
  return <span className="animal-portrait animal-illustration" aria-hidden="true"
    style={{ backgroundSize: `${columns * 100}% ${rows * 100}%`, backgroundPosition: `${x}% ${y}%` }} />
}
