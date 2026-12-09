import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 60000,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('invoicepilot_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const requestPath = error.config?.url || ''
      const requestAuthorization =
        error.config?.headers?.Authorization ?? error.config?.headers?.get?.('Authorization')
      const requestToken = requestAuthorization?.replace(/^Bearer\s+/, '')
      const currentToken = localStorage.getItem('invoicepilot_token')
      if (
        !/\/auth\/(login|register)\/?$/.test(requestPath) &&
        requestToken &&
        requestToken === currentToken
      ) {
        localStorage.removeItem('invoicepilot_token')
        localStorage.removeItem('invoicepilot_user')
        window.dispatchEvent(new Event('auth:unauthorized'))
      }
    }
    return Promise.reject(error)
  }
)

export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  me: () => api.get('/auth/me'),
  updateProfile: (data) => api.put('/auth/me', data),
  logout: () => api.post('/auth/logout'),
}

export const invoicesAPI = {
  list: (params) => api.get('/invoices', { params }),
  get: (id) => api.get(`/invoices/${id}`),
  upload: (files, onUploadProgress) => {
    const formData = new FormData()
    files.forEach((f) => formData.append('files', f))
    return api.post('/invoices/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress,
    })
  },
  uploadHistory: () => api.get('/invoices/uploads/history'),
  extract: (id, provider) =>
    api.post(`/invoices/${id}/extract`, null, {
      params: provider ? { provider } : undefined,
    }),
  update: (id, data) => api.put(`/invoices/${id}`, data),
  validate: (id) => api.post(`/invoices/${id}/validate`),
  approvePayment: (id, status) =>
    api.patch(`/invoices/${id}/payment-status`, { payment_status: status }),
  updateCategory: (id, category) =>
    api.patch(`/invoices/${id}/category`, { category }),
  delete: (id) => api.delete(`/invoices/${id}`),
  generateSummary: (id, provider) =>
    api.post(`/invoices/${id}/summary`, null, {
      params: provider ? { provider } : undefined,
    }),
  downloadFile: (id) =>
    api.get(`/invoices/${id}/file`, { responseType: 'blob' }),
}

export const analyticsAPI = {
  dashboard: () => api.get('/analytics/dashboard'),
  overview: (params) => api.get('/analytics/overview', { params }),
  categories: () => api.get('/analytics/categories'),
  vendors: () => api.get('/analytics/vendors'),
}

export const reportsAPI = {
  invoicePdf: (id) =>
    api.get(`/reports/invoice/${id}/pdf`, { responseType: 'blob' }),
  combinedPdf: (params) =>
    api.get('/reports/combined/pdf', { params, responseType: 'blob' }),
  monthlyPdf: (month) =>
    api.get('/reports/monthly/pdf', {
      params: month ? { month } : undefined,
      responseType: 'blob',
    }),
  excelReport: (params) =>
    api.get('/reports/excel', { params, responseType: 'blob' }),
  monthlySummary: (month) =>
    api.get('/reports/monthly/summary', {
      params: month ? { month } : undefined,
    }),
}

export const aiAPI = {
  status: () => api.get('/ai/status'),
  updateProvider: (provider) => api.put('/ai/provider', { provider }),
}

export const chatAPI = {
  ask: (message, history = []) => api.post('/chat/message', { message, history }),
}

export default api
