export const STAFF_ROLES = ['manager', 'supervisor', 'production_manager', 'crop_manager', 'worker']

const branchOperations = ['overview', 'animals', 'enclosures', 'crops', 'production', 'inventory',
  'workers', 'sales', 'expenses', 'utilities', 'reports', 'orders', 'tracker', 'complaints']
const companyOperations = [...branchOperations, 'branches', 'settings']

const permissions = {
  owner: [...companyOperations, 'staff'],
  admin: companyOperations,
  manager: branchOperations,
  supervisor: ['enclosures', 'production', 'complaints'],
  production_manager: ['enclosures', 'production', 'tracker', 'complaints'],
  crop_manager: ['crops', 'tracker', 'complaints'],
  worker: ['complaints'],
}

export function servicesFor(role) {
  return Object.hasOwn(permissions, role) ? permissions[role] : []
}

export function companyWide(role) {
  return role === 'owner' || role === 'admin'
}

export function canAccess(user, service) {
  return Boolean(user && servicesFor(user.role).includes(service))
}
