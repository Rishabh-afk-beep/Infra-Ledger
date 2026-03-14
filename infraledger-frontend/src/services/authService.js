import { initializeApp, getApps } from 'firebase/app'
import {
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth'
import api from './api'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
}

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig)
export const auth = getAuth(app)

export async function loginWithEmailPassword(email, password) {
  return signInWithEmailAndPassword(auth, email, password)
}

export async function registerWithEmailPassword(email, password) {
  return createUserWithEmailAndPassword(auth, email, password)
}

export async function logoutUser() {
  return signOut(auth)
}

export function subscribeAuthChange(handler) {
  return onAuthStateChanged(auth, handler)
}

export async function verifyCurrentUser() {
  const response = await api.post('/api/v1/auth/verify')
  return response.data?.data
}

export async function registerCurrentUserProfile(payload) {
  const response = await api.post('/api/v1/auth/register', payload)
  return response.data?.data
}
