export const staffRoles = ['manager', 'supervisor', 'production_manager', 'crop_manager', 'worker']
export const companyWide = user => ['owner', 'admin'].includes(user?.role)
export const canAccess = (user, service) => Boolean(user?.permissions?.includes(service))
export const canManageOrders = user => ['owner', 'admin', 'manager'].includes(user?.role)
export const canPlanOutput = user => canManageOrders(user) || user?.role === 'production_manager'
