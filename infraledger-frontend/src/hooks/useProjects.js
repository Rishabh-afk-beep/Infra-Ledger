import { useContext } from 'react'
import { ProjectContext } from '../context/ProjectContext'

export default function useProjects() {
  return useContext(ProjectContext)
}
