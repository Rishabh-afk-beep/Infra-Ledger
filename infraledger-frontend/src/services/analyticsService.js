import api from './api'

export async function getDashboardStats() {
  const response = await api.get('/api/v1/analytics/dashboard')
  return response.data?.data
}

export async function analyzeProject(id) {
  const response = await api.post(`/api/v1/projects/${id}/analyze`)
  return response.data?.data
}

export async function getProjectRiskTrend(id) {
  const response = await api.get(`/api/v1/projects/${id}/risk-trend`)
  return response.data?.data ?? []
}

export async function reviewAnalysis(id, note) {
  const response = await api.patch(`/api/v1/projects/${id}/analysis/review`, { review_note: note })
  return response.data?.data
}
