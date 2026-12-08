import { createContext, useContext } from 'react'

export const WorkspaceModeContext = createContext(null)

export function useWorkspaceMode() {
  const context = useContext(WorkspaceModeContext)
  if (!context) {
    throw new Error('useWorkspaceMode must be used inside WorkspaceModeContext')
  }
  return context
}
