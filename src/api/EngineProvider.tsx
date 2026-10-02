import { useMemo, type ReactNode } from 'react'
import { useAuth } from '../auth/auth'
import { createEngineClient } from './client'
import { EngineContext } from './engine'

/** Provides the engine client, carrying the signed-in person's token on every call. */
export function EngineProvider({ baseUrl, children }: { baseUrl: string; children: ReactNode }) {
  const { getToken } = useAuth()
  const engine = useMemo(() => createEngineClient({ baseUrl, getToken }), [baseUrl, getToken])
  return <EngineContext value={engine}>{children}</EngineContext>
}
