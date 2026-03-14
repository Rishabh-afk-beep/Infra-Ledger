import api from './api'

export async function getProjects(params = {}) {
  const response = await api.get('/api/v1/projects', { params })
  return response.data?.data
}

export async function getProject(id) {
  const response = await api.get(`/api/v1/projects/${id}`)
  return response.data?.data
}

export async function createProject(data) {
  const response = await api.post('/api/v1/projects', data)
  return response.data?.data
}

export async function updateProject(id, data) {
  const response = await api.patch(`/api/v1/projects/${id}`, data)
  return response.data?.data
}

export async function getProjectTransactions(id) {
  const response = await api.get(`/api/v1/projects/${id}/transactions`)
  return response.data?.data ?? []
}

export async function getContractors() {
  const response = await api.get('/api/v1/projects/contractors')
  const items = response.data?.data ?? []
  return items.map((item) => ({
    value: item.firebase_uid,
    label: item.display_name || item.organization || item.email || item.firebase_uid,
  }))
}
