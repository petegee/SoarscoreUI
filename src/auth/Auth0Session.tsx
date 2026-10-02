// Signing in through Auth0 (kanban/in-progress/sign-in-and-identity.md WI-2;
// docs/architecture.md §6). Authorization Code + PKCE, with refresh tokens
// kept in memory (LADR-0001).

import { Auth0Provider, useAuth0 } from '@auth0/auth0-react'
import { useMemo, type ReactNode } from 'react'
import type { Auth0Config } from '../config'
import { AuthContext, type Auth } from './auth'
import { signedInMarker, useResumeSession } from './resume'

export function Auth0Session({ config, children }: { config: Auth0Config; children: ReactNode }) {
  return (
    <Auth0Provider
      domain={config.domain}
      clientId={config.clientId}
      authorizationParams={{
        redirect_uri: window.location.origin,
        audience: config.audience,
        // openid, profile and email let the engine read the person's verified
        // email from Auth0's /userinfo at their first sign-in.
        // offline_access brings the refresh token.
        scope: 'openid profile email offline_access',
      }}
      useRefreshTokens
    >
      <Auth0Bridge>{children}</Auth0Bridge>
    </Auth0Provider>
  )
}

function Auth0Bridge({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated, error, getAccessTokenSilently, loginWithRedirect, logout } =
    useAuth0()

  const auth = useMemo<Auth>(
    () => ({
      status: isLoading ? 'loading' : isAuthenticated ? 'signedIn' : 'signedOut',
      error,
      getToken: () => getAccessTokenSilently(),
      signIn: () =>
        void loginWithRedirect({
          appState: { returnTo: window.location.pathname + window.location.search },
        }),
      signOut: () => {
        signedInMarker.clear()
        void logout({ logoutParams: { returnTo: window.location.origin } })
      },
    }),
    [isLoading, isAuthenticated, error, getAccessTokenSilently, loginWithRedirect, logout],
  )

  useResumeSession(auth)

  return <AuthContext value={auth}>{children}</AuthContext>
}
