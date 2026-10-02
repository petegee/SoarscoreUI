/// <reference types="vite/client" />

// Public build-time configuration, read by src/config.ts.
interface ImportMetaEnv {
  readonly VITE_API_BASE?: string
  readonly VITE_AUTH_MODE?: string
  readonly VITE_AUTH0_DOMAIN?: string
  readonly VITE_AUTH0_CLIENT_ID?: string
  readonly VITE_AUTH0_AUDIENCE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
