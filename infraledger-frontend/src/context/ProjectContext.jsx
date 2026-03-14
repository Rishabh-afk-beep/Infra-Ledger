import { createContext, useMemo } from 'react'
import { getProjects } from '../services/projectService'
import { usePolling } from '../hooks/usePolling'

export const ProjectContext = createContext(null)

export function ProjectProvider({ children }) {
  const { data, loading, error, lastUpdated, refetch } = usePolling(
    () => getProjects({ page: 1, limit: 100 }),
    10000,
    [],
  )

  const value = useMemo(
    () => ({
      projects: data?.data ?? [],
      pagination: data?.pagination ?? null,
      loading,
      error,
      lastUpdated,
      refetch,
    }),
    [data, loading, error, lastUpdated, refetch],
  )

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>
}
