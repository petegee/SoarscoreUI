import { createContext, useContext } from 'react'
import type { EngineClient } from './client'

/** The engine client for the signed-in person, provided by EngineProvider. */
export const EngineContext = createContext<EngineClient | null>(null)

export function useEngine(): EngineClient {
  const engine = useContext(EngineContext)
  if (!engine) throw new Error('useEngine must be used inside an EngineProvider')
  return engine
}
