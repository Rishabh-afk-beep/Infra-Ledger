import { Suspense, lazy, useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/auth/ProtectedRoute'
import DashboardLayout from './components/layout/DashboardLayout'
import { ROLES } from './constants/roles'
import useAuth from './hooks/useAuth'

function lazyWithPreload(factory) {
  const Component = lazy(factory)
  Component.preload = factory
  return Component
}

const ContractorDashboardPage = lazyWithPreload(() => import('./pages/ContractorDashboard'))
const CreateProjectPage = lazyWithPreload(() => import('./pages/CreateProject'))
const GovernmentDashboardPage = lazyWithPreload(() => import('./pages/GovernmentDashboard'))
const LoginPage = lazyWithPreload(() => import('./pages/Login'))
const NotFoundPage = lazyWithPreload(() => import('./pages/NotFound'))
const ProjectDetailPage = lazyWithPreload(() => import('./pages/ProjectDetail'))
const PublicDashboardPage = lazyWithPreload(() => import('./pages/PublicDashboard'))

function RouteFallback() {
  return <div className="p-6 text-sm text-brand-muted">Loading page...</div>
}

function DashboardRedirect() {
  const { currentUser, userRole } = useAuth()
  if (!currentUser) return <Navigate to="/dashboard" replace />
  if (userRole === ROLES.GOVERNMENT) return <Navigate to="/gov/dashboard" replace />
  if (userRole === ROLES.CONTRACTOR) return <Navigate to="/contractor/dashboard" replace />
  return <Navigate to="/dashboard" replace />
}

function PublicLayoutWrapper() {
  return (
    <DashboardLayout
      title="Citizen Dashboard"
      menuItems={[
        { label: 'Overview', to: '/dashboard', icon: 'overview' },
        { label: 'Login', to: '/login', icon: 'profile' },
      ]}
    >
      <PublicDashboardPage />
    </DashboardLayout>
  )
}

function GovernmentLayoutWrapper() {
  return (
    <DashboardLayout
      title="Government Dashboard"
      menuItems={[
        { label: 'Overview', to: '/gov/dashboard', icon: 'overview' },
        { label: 'Create Project', to: '/gov/projects/new', icon: 'create' },
      ]}
    >
      <GovernmentDashboardPage />
    </DashboardLayout>
  )
}

function ContractorLayoutWrapper() {
  return (
    <DashboardLayout
      title="Contractor Dashboard"
      menuItems={[
        { label: 'My Projects', to: '/contractor/dashboard', icon: 'projects' },
        { label: 'Upload Proof', to: '/contractor/dashboard', icon: 'upload' },
        { label: 'Submission History', to: '/contractor/dashboard', icon: 'alerts' },
      ]}
    >
      <ContractorDashboardPage />
    </DashboardLayout>
  )
}

function ProjectDetailLayoutWrapper() {
  return (
    <DashboardLayout
      title="Project Details"
      menuItems={[
        { label: 'Overview', to: '/dashboard', icon: 'overview' },
        { label: 'Projects', to: '/dashboard', icon: 'projects' },
      ]}
    >
      <ProjectDetailPage />
    </DashboardLayout>
  )
}

function CreateProjectLayoutWrapper() {
  return (
    <DashboardLayout
      title="Create Project"
      menuItems={[
        { label: 'Overview', to: '/gov/dashboard', icon: 'overview' },
        { label: 'Create Project', to: '/gov/projects/new', icon: 'create' },
      ]}
    >
      <CreateProjectPage />
    </DashboardLayout>
  )
}

export default function App() {
  const { currentUser, userRole } = useAuth()

  useEffect(() => {
    const preloaders = [PublicDashboardPage.preload, ProjectDetailPage.preload]

    if (!currentUser) {
      preloaders.push(LoginPage.preload)
    } else if (userRole === ROLES.GOVERNMENT) {
      preloaders.push(GovernmentDashboardPage.preload, CreateProjectPage.preload)
    } else if (userRole === ROLES.CONTRACTOR) {
      preloaders.push(ContractorDashboardPage.preload)
    }

    const runPrefetch = () => {
      Promise.allSettled(preloaders.map((loader) => loader())).catch(() => undefined)
    }

    if ('requestIdleCallback' in window) {
      const callbackId = window.requestIdleCallback(runPrefetch)
      return () => window.cancelIdleCallback(callbackId)
    }

    const timeoutId = window.setTimeout(runPrefetch, 250)
    return () => window.clearTimeout(timeoutId)
  }, [currentUser, userRole])

  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<LoginPage />} />
        <Route path="/" element={<DashboardRedirect />} />
        <Route path="/dashboard" element={<PublicLayoutWrapper />} />
        <Route path="/project/:projectId" element={<ProjectDetailLayoutWrapper />} />

        <Route element={<ProtectedRoute allowedRoles={[ROLES.GOVERNMENT]} />}>
          <Route path="/gov/dashboard" element={<GovernmentLayoutWrapper />} />
          <Route path="/gov/projects/new" element={<CreateProjectLayoutWrapper />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={[ROLES.CONTRACTOR]} />}>
          <Route path="/contractor/dashboard" element={<ContractorLayoutWrapper />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  )
}
