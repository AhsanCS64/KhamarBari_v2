export const PRODUCTION_UNITS = {
  milk: 'L', egg: 'pcs', weight: 'kg', breeding: 'head',
  birth: 'head', death: 'head', slaughter: 'head', harvest: 'kg',
}

const dairy = ['cow', 'goat', 'sheep', 'buffalo']
const poultry = ['chicken', 'duck', 'goose', 'turkey', 'quail', 'pigeon']
const aquatic = ['fish', 'shrimp', 'tilapia', 'carp', 'catfish', 'prawn', 'crab']
const breeding = [...dairy, ...poultry, 'rabbit', 'pig']

export const ACTIVITY_SPECIES = {
  milk: dairy, egg: poultry, birth: breeding, breeding, harvest: aquatic,
}

export const FEMALE_ACTIVITIES = new Set(['milk', 'egg', 'birth'])
export const MEAT_BY_SPECIES = {
  cow: 'beef', goat: 'mutton', sheep: 'mutton', chicken: 'chicken_meat',
  ...Object.fromEntries(aquatic.map(species => [species, 'fish'])),
}

export function meatCategory(species) {
  return Object.hasOwn(MEAT_BY_SPECIES, species) ? MEAT_BY_SPECIES[species] : 'meat'
}

export function headcountDelta(record) {
  if (record.type === 'birth') return record.quantity
  if (record.type === 'death' || record.type === 'slaughter') return -record.quantity
  if (record.type === 'harvest') return -(record.harvestedHeads || 0)
  return 0
}
