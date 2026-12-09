const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5080'

export type LoginResponse = {
  accessToken: string
  expiresAtUtc: string
}

export type CurrentUser = {
  userId: string
  email: string
  role: 'Admin' | 'Staff'
  tenantId: string
}

export type DashboardSummary = {
  activeProductCount: number
  activeWarehouseCount: number
  totalQuantityOnHand: number
  totalInventoryCostValue: number
  receivedPurchaseCount: number
  receivedPurchaseAmount: number
  draftPurchaseCount: number
  completedSalesCount: number
  completedSalesAmount: number
  draftSalesCount: number
  totalPaymentsReceived: number
  totalOutstandingAmount: number
}

export type Product = {
  id: string
  name: string
  sku: string
  barcode: string | null
  unitOfMeasure: string
  unitCost: number
  sellingPrice: number
  isActive: boolean
  createdAtUtc: string
}

export type ProductPage = {
  page: number
  pageSize: number
  totalCount: number
  totalPages: number
  products: Product[]
}

export type Warehouse = {
  id: string
  name: string
  code: string
  locationDescription: string | null
  isActive: boolean
}

export type Purchase = {
  id: string
  reference: string
  supplierName: string
  status: 'Draft' | 'Received' | 'Cancelled'
  totalAmount: number
  createdAtUtc: string
  itemCount: number
}

export type PurchaseDetail = Omit<Purchase, 'itemCount'> & {
  items: { id: string; productId: string; productName: string; quantity: number; unitCost: number; lineTotal: number }[]
}

export type Sale = {
  id: string
  reference: string
  customerName: string | null
  customerPhone: string | null
  status: 'Draft' | 'Completed' | 'Cancelled'
  totalAmount: number
  createdAtUtc: string
  warehouseId: string
  warehouseName: string
  itemCount: number
  paymentCount: number
  paidAmount: number
  outstandingAmount: number
  paymentStatus: 'Unpaid' | 'PartiallyPaid' | 'Paid'
}

export type SaleDetail = Omit<Sale, 'itemCount' | 'paymentCount' | 'paidAmount' | 'outstandingAmount' | 'paymentStatus'> & {
  items: { id: string; productId: string; productName: string; quantity: number; unitPrice: number; lineTotal: number }[]
  payments: { id: string; amount: number; paymentMethod: string; reference: string | null; receivedAtUtc: string }[]
  paidAmount: number
  outstandingAmount: number
  paymentStatus: 'Unpaid' | 'PartiallyPaid' | 'Paid'
}

export type StockBalance = {
  productId: string
  productName: string
  warehouseId: string
  warehouseName: string
  quantityOnHand: number
}

export type StockMovement = {
  id: string
  productId: string
  productName: string
  warehouseId: string
  warehouseName: string
  quantityChange: number
  type: string
  reference: string | null
  note: string | null
  createdAtUtc: string
}

export type UserRecord = {
  id: string
  email: string
  role: 'Admin' | 'Staff'
  isActive: boolean
  createdAtUtc: string
}

export type AuditEntry = {
  id: string
  actorEmail: string
  action: string
  entityName: string
  entityId: string | null
  details: string | null
  createdAtUtc: string
}

type RequestOptions = RequestInit & {
  skipAuth?: boolean
}

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { skipAuth, ...fetchOptions } = options
  const token = localStorage.getItem('inventory_access_token')
  const headers = new Headers(fetchOptions.headers)

  if (!headers.has('Content-Type') && fetchOptions.body) {
    headers.set('Content-Type', 'application/json')
  }

  if (!skipAuth && token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...fetchOptions,
    headers,
  })

  if (!response.ok) {
    let message = `Request failed with status ${response.status}.`
    try {
      const body = await response.json()
      message = body.message ?? body.title ?? message
    } catch {
      // Keep the status-based message when the response is not JSON.
    }
    throw new ApiError(message, response.status)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return response.json() as Promise<T>
}

export const api = {
  login: (email: string, password: string, businessName?: string) =>
    request<LoginResponse>('/api/auth/login', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ email, password, businessName }),
    }),

  currentUser: () => request<CurrentUser>('/api/auth/me'),

  dashboard: () => request<DashboardSummary>('/api/dashboard/summary'),

  products: (params: {
    page?: number
    pageSize?: number
    search?: string
    isActive?: string
  }) => {
    const query = new URLSearchParams()
    query.set('page', String(params.page ?? 1))
    query.set('pageSize', String(params.pageSize ?? 20))
    if (params.search) query.set('search', params.search)
    if (params.isActive) query.set('isActive', params.isActive)
    return request<ProductPage>(`/api/products?${query.toString()}`)
  },

  createProduct: (body: {
    name: string
    sku: string
    barcode?: string
    unitOfMeasure: string
    unitCost: number
    sellingPrice: number
  }) =>
    request<Product>('/api/products', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateProduct: (id: string, body: {
    name: string
    sku: string
    barcode?: string
    unitOfMeasure: string
    unitCost: number
    sellingPrice: number
  }) =>
    request<Product>(`/api/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  setProductActive: (id: string, active: boolean) =>
    request(`/api/products/${id}/${active ? 'activate' : 'deactivate'}`, {
      method: 'PATCH',
    }),

  warehouses: () => request<Warehouse[]>('/api/warehouses'),

  createWarehouse: (body: {
    name: string
    code: string
    locationDescription?: string
  }) =>
    request<Warehouse>('/api/warehouses', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateWarehouse: (id: string, body: {
    name: string
    code: string
    locationDescription?: string
  }) =>
    request<Warehouse>(`/api/warehouses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  setWarehouseActive: (id: string, active: boolean) =>
    request(`/api/warehouses/${id}/${active ? 'activate' : 'deactivate'}`, {
      method: 'PATCH',
    }),

  purchases: (params: {
    search?: string
    status?: string
    fromUtc?: string
    toUtc?: string
    page?: number
    pageSize?: number
  } = {}) => {
    const query = new URLSearchParams()
    query.set('page', String(params.page ?? 1))
    query.set('pageSize', String(params.pageSize ?? 20))
    if (params.search) query.set('search', params.search)
    if (params.status) query.set('status', params.status)
    if (params.fromUtc) query.set('fromUtc', params.fromUtc)
    if (params.toUtc) query.set('toUtc', params.toUtc)
    return request<{ page: number; pageSize: number; totalCount: number; totalPages: number; purchases: Purchase[] }>(
      `/api/purchases?${query.toString()}`,
    )
  },

  createPurchase: (body: {
    reference: string
    supplierName: string
    items: { productId: string; quantity: number; unitCost: number }[]
  }) =>
    request<Purchase>('/api/purchases', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  purchase: (id: string) => request<PurchaseDetail>(`/api/purchases/${id}`),

  updatePurchase: (id: string, body: {
    reference: string
    supplierName: string
    items: { productId: string; quantity: number; unitCost: number }[]
  }) =>
    request<PurchaseDetail>(`/api/purchases/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  receivePurchase: (id: string, warehouseId: string) =>
    request(`/api/purchases/${id}/receive`, {
      method: 'POST',
      body: JSON.stringify({ warehouseId }),
    }),

  cancelPurchase: (id: string) =>
    request(`/api/purchases/${id}/cancel`, {
      method: 'POST',
    }),

  sales: (params: {
    search?: string
    status?: string
    paymentStatus?: string
    fromUtc?: string
    toUtc?: string
    page?: number
    pageSize?: number
  } = {}) => {
    const query = new URLSearchParams()
    query.set('page', String(params.page ?? 1))
    query.set('pageSize', String(params.pageSize ?? 20))
    if (params.search) query.set('search', params.search)
    if (params.status) query.set('status', params.status)
    if (params.paymentStatus) query.set('paymentStatus', params.paymentStatus)
    if (params.fromUtc) query.set('fromUtc', params.fromUtc)
    if (params.toUtc) query.set('toUtc', params.toUtc)
    return request<{ page: number; pageSize: number; totalCount: number; totalPages: number; items: Sale[] }>(
      `/api/sales?${query.toString()}`,
    )
  },

  createSale: (body: {
    warehouseId: string
    reference: string
    customerName?: string
    customerPhone?: string
    items: { productId: string; quantity: number; unitPrice: number }[]
  }) =>
    request<Sale>('/api/sales', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  sale: (id: string) => request<SaleDetail>(`/api/sales/${id}`),

  updateSale: (id: string, body: {
    warehouseId: string
    reference: string
    customerName?: string
    customerPhone?: string
    items: { productId: string; quantity: number; unitPrice: number }[]
  }) =>
    request<SaleDetail>(`/api/sales/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  completeSale: (id: string) =>
    request(`/api/sales/${id}/complete`, {
      method: 'POST',
    }),

  cancelSale: (id: string) =>
    request(`/api/sales/${id}/cancel`, {
      method: 'POST',
    }),

  recordPayment: (id: string, body: { amount: number; paymentMethod: string; reference?: string }) =>
    request(`/api/sales/${id}/payments`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  stockBalances: () => request<StockBalance[]>('/api/stock-balances'),

  stockMovements: (params: {
    productId?: string
    warehouseId?: string
    fromUtc?: string
    toUtc?: string
    page?: number
    pageSize?: number
  } = {}) => {
    const query = new URLSearchParams()
    query.set('page', String(params.page ?? 1))
    query.set('pageSize', String(params.pageSize ?? 20))
    if (params.productId) query.set('productId', params.productId)
    if (params.warehouseId) query.set('warehouseId', params.warehouseId)
    if (params.fromUtc) query.set('fromUtc', params.fromUtc)
    if (params.toUtc) query.set('toUtc', params.toUtc)
    return request<{
      page: number
      pageSize: number
      totalCount: number
      totalPages: number
      movements: StockMovement[]
    }>(`/api/stock-movements?${query.toString()}`)
  },

  createTransfer: (body: {
    productId: string
    sourceWarehouseId: string
    destinationWarehouseId: string
    quantity: number
    reference?: string
    note?: string
  }) =>
    request('/api/stock-transfers', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  createAdjustment: (body: {
    productId: string
    warehouseId: string
    direction: 'Increase' | 'Decrease'
    quantity: number
    reference?: string
    note?: string
  }) =>
    request('/api/stock-adjustments', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  users: (params: { isActive?: string; page?: number; pageSize?: number } = {}) => {
    const query = new URLSearchParams()
    query.set('page', String(params.page ?? 1))
    query.set('pageSize', String(params.pageSize ?? 50))
    if (params.isActive) query.set('isActive', params.isActive)
    return request<{ users: UserRecord[]; totalCount: number; totalPages: number }>(
      `/api/users?${query.toString()}`,
    )
  },

  createStaff: (body: { email: string; password: string }) =>
    request('/api/users/staff', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  setUserActive: (id: string, active: boolean) =>
    request(`/api/users/${id}/${active ? 'activate' : 'deactivate'}`, {
      method: 'PATCH',
    }),

  updateUserRole: (id: string, role: 'Admin' | 'Staff') =>
    request(`/api/users/${id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),

  reports: {
    purchases: () => request<{ summary: Record<string, number>; items: Purchase[] }>('/api/reports/purchases?page=1&pageSize=50'),
    sales: () => request<{ summary: Record<string, number>; items: Sale[] }>('/api/reports/sales?page=1&pageSize=50'),
    auditTrail: () => request<{ items: AuditEntry[] }>('/api/reports/audit-trail?page=1&pageSize=50'),
  },
}

