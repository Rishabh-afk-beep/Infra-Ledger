import api from './api'

export async function releaseFunds(projectId, data) {
  const response = await api.post(`/api/v1/projects/${projectId}/funds`, data)
  return response.data?.data
}
