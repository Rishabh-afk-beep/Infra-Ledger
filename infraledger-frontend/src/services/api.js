import axios from 'axios'
import toast from 'react-hot-toast'

let getAuthToken = async () => null
let onUnauthorized = () => {}

export function configureApiInterceptors({ tokenGetter, unauthorizedHandler }) {
  getAuthToken = tokenGetter || getAuthToken
  onUnauthorized = unauthorizedHandler || onUnauthorized
}

const api = axios.create({
  baseURL: (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, ''),
  timeout: 10000,
})

api.interceptors.request.use(async (config) => {
  const token = await getAuthToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status
    if (status === 401) {
      onUnauthorized()
    } else if (status === 403) {
      toast.error('Unauthorized action')
    } else if (status >= 500) {
      toast.error('Server error. Please try again')
    }
    return Promise.reject(error)
  },
)

export default api
