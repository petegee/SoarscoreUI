import { lazy, Suspense, type ReactNode } from 'react'
import type { AppConfig } from '../config'
import { Auth0Session } from './Auth0Session'

// import.meta.env.DEV is false in a production build, so the bundler drops
// this import and the development token source never ships.
const DevSession = import.meta.env.DEV ? lazy(() => import('./DevSession')) : undefined

/** Provides the configured sign-in source: Auth0, or the development token source. */
export function AuthSession({ auth, children }: { auth: AppConfig['auth']; children: ReactNode }) {
  if (auth.mode === 'auth0') return <Auth0Session config={auth}>{children}</Auth0Session>
  if (!DevSession) throw new Error('Mock sign-in exists only in development builds.')
  return (
    <Suspense fallback={null}>
      <DevSession>{children}</DevSession>
    </Suspense>
  )
}
