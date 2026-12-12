export const orderProducts = {
  harvest: 'kg', milk: 'L', egg: 'pcs', beef: 'kg', mutton: 'kg',
  chicken_meat: 'kg', fish: 'kg', meat: 'kg',
}

export const orderStates = ['draft', 'confirmed', 'in_production', 'ready', 'fulfilled', 'cancelled']

export const nextOrderAction = { draft: 'confirm', confirmed: 'start', in_production: 'ready', ready: 'fulfill' }

export const orderName = (t, product, cropName) => cropName || t('ops.product_' + product)
