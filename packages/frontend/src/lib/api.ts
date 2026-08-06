import { apiBase, readJson } from './apiBase'

const API_BASE = apiBase()

export interface ApiResponse<T = unknown> {
  success: boolean
  data?: T
  message?: string
  error?: string
}

export interface ApiError {
  status: number
  message: string
  details?: unknown
}

class ApiClient {
  private baseUrl: string
  private token: string | null = null

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl
  }

  setToken(token: string | null) {
    this.token = token
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    }

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`
    }

    const response = await fetch(url, {
      ...options,
      headers,
    })

    const data = await readJson<any>(response)

    if (!response.ok) {
      throw {
        status: response.status,
        message: data.message || data.error || 'Request failed',
        details: data,
      } as ApiError
    }

    return data
  }

  async get<T>(endpoint: string, params?: Record<string, string>): Promise<T> {
    const queryString = params
      ? '?' + new URLSearchParams(params).toString()
      : ''
    return this.request<T>(endpoint + queryString, { method: 'GET' })
  }

  async post<T>(endpoint: string, body?: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    })
  }

  async put<T>(endpoint: string, body?: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    })
  }

  async patch<T>(endpoint: string, body?: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
    })
  }

  async delete<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, { method: 'DELETE' })
  }
}

export const api = new ApiClient(API_BASE)

// Auth API
export const authApi = {
  login: (email: string, password: string) =>
    api.post<{ user: unknown; token: string }>('/auth/login', { email, password }),

  register: (username: string, email: string, password: string) =>
    api.post<{ user: unknown; token: string }>('/auth/register', { username, email, password }),

  logout: () => api.post('/auth/logout'),

  me: () => api.get<{ user: unknown }>('/auth/me'),

  refreshToken: () => api.post<{ token: string }>('/auth/refresh'),
}

// User API
export const userApi = {
  getProfile: (userId: string) =>
    api.get<{ user: unknown }>(`/users/${userId}`),

  updateProfile: (updates: Record<string, unknown>) =>
    api.patch<{ user: unknown }>('/users/me', updates),

  getStats: (userId: string) =>
    api.get<{ stats: unknown }>(`/users/${userId}/stats`),

  getAchievements: (userId: string) =>
    api.get<{ achievements: unknown[] }>(`/users/${userId}/achievements`),

  reportUser: (userId: string, reason: string, details?: string) =>
    api.post('/users/report', { userId, reason, details }),

  blockUser: (userId: string) =>
    api.post(`/users/${userId}/block`),

  unblockUser: (userId: string) =>
    api.delete(`/users/${userId}/block`),
}

// Match API
export const matchApi = {
  getHistory: (page = 1, limit = 20) =>
    api.get<{ matches: unknown[]; total: number }>('/matches/history', {
      page: page.toString(),
      limit: limit.toString(),
    }),

  getMatch: (matchId: string) =>
    api.get<{ match: unknown }>(`/matches/${matchId}`),

  rateMatch: (matchId: string, rating: 'positive' | 'negative', feedback?: string) =>
    api.post(`/matches/${matchId}/rate`, { rating, feedback }),
}

// Karma API
export const karmaApi = {
  getLeaderboard: (period: 'daily' | 'weekly' | 'monthly' | 'all' = 'weekly') =>
    api.get<{ leaderboard: unknown[] }>('/karma/leaderboard', { period }),

  getHistory: (page = 1, limit = 20) =>
    api.get<{ history: unknown[]; total: number }>('/karma/history', {
      page: page.toString(),
      limit: limit.toString(),
    }),
}

// ICE / TURN API — credentials are minted per-user and expire, so they are
// fetched at runtime and never baked into the bundle.
export interface IceConfig {
  iceServers: RTCIceServer[]
  turnAvailable: boolean
  ttl: number | null
}

export const iceApi = {
  getServers: () => api.get<IceConfig>('/ice'),
}

// Billing & plans API
export interface PlanView {
  id: string
  name: string
  priceCents: number
  yearlyPriceCents: number
  tagline: string
  features: string[]
  deprecated?: boolean
}

export interface BillingStatus {
  enabled: boolean
  mode: 'test' | 'live' | 'off'
  plan: PlanView
  intervals: { monthly: boolean; yearly: boolean }
}

export interface EntitlementSnapshot {
  plan: string
  planName: string
  status: string
  currentPeriodEnd: string | null
  cancelAtPeriodEnd: boolean
  limits: {
    rewind: { used: number; limit: number | null; remaining: number | null }
    savedConnections: number | null
  }
  karmaTier?: string
  savedConnections?: number
  pendingLikes?: number
}

export const billingApi = {
  /** Public — safe to call logged out, which the pricing page needs. */
  getPlans: () => api.get<{ plans: PlanView[]; freeLimits: Record<string, number> }>('/plans'),

  getStatus: () => api.get<BillingStatus>('/billing/status'),

  getEntitlements: () => api.get<EntitlementSnapshot>('/me/entitlements'),

  /** Returns a Stripe Checkout URL for the caller to redirect to. */
  checkout: (interval: 'monthly' | 'yearly') =>
    api.post<{ url: string; sessionId: string }>('/billing/checkout', { interval }),

  /** Manage payment method or cancel. */
  portal: () => api.post<{ url: string }>('/billing/portal'),
}

export default api
