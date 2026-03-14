import api from './api'

export async function uploadProof(projectId, { description, files, onFileProgress }) {
  const formData = new FormData()
  formData.append('description', description)
  for (const file of files) {
    formData.append('files', file)
  }

  const totalFileBytes = files.reduce((sum, file) => sum + (file.size || 0), 0)

  try {
    const response = await api.post(`/api/v1/projects/${projectId}/proofs`, formData, {
      timeout: 180000,
      onUploadProgress: (event) => {
        if (!onFileProgress || totalFileBytes <= 0) return
        const loaded = Math.max(0, Math.min(event.loaded || 0, totalFileBytes))
        let consumed = 0
        for (const file of files) {
          const fileSize = Math.max(1, file.size || 1)
          const fileLoaded = Math.max(0, Math.min(fileSize, loaded - consumed))
          const percent = Math.min(100, Math.round((fileLoaded / fileSize) * 100))
          onFileProgress(file.name, percent)
          consumed += fileSize
        }
      },
    })

    const payload = response.data?.data
    const uploaded = Array.isArray(payload) ? payload : payload ? [payload] : []
    if (onFileProgress) {
      for (const file of files) {
        onFileProgress(file.name, 100)
      }
    }
    return { uploaded, failed: [] }
  } catch (error) {
    const message =
      error?.response?.data?.error
      || error?.response?.data?.detail
      || error?.message
      || 'Upload failed'
    return {
      uploaded: [],
      failed: files.map((file) => ({ file, message })),
    }
  }
}

export async function getProofs(projectId) {
  const response = await api.get(`/api/v1/projects/${projectId}/proofs`)
  return response.data?.data ?? []
}
