import '@mantine/core/styles.css'
import './index.css'
import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { EngineProvider } from './api/EngineProvider'
import { AuthSession } from './auth/AuthSession'
import { readConfig, type AppConfig } from './config'
import { AppErrorBoundary } from './shell/ErrorFallback'
import { retryUnlessRefused } from './common/retry'
import { createAppRouter } from './router'
import { cssVariablesResolver, theme } from './theme'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

let config: AppConfig
try {
  config = readConfig(import.meta.env, { isDevBuild: import.meta.env.DEV })
} catch (error) {
  showConfigError(root, error)
  throw error
}

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: retryUnlessRefused } } })
const router = createAppRouter()

createRoot(root).render(
  <StrictMode>
    <MantineProvider defaultColorScheme="auto" theme={theme} cssVariablesResolver={cssVariablesResolver}>
      <AppErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <AuthSession auth={config.auth}>
            <EngineProvider baseUrl={config.apiBase}>
              <App router={router} />
            </EngineProvider>
          </AuthSession>
        </QueryClientProvider>
      </AppErrorBoundary>
    </MantineProvider>
  </StrictMode>,
)

// Fail fast, but visibly: a blank page hides the problem.
function showConfigError(container: HTMLElement, error: unknown) {
  const heading = document.createElement('h1')
  heading.textContent = 'SoarscoreUI: configuration error'
  const detail = document.createElement('pre')
  detail.className = 'config-error'
  detail.textContent = error instanceof Error ? error.message : String(error)
  const main = document.createElement('main')
  main.className = 'config-error-page'
  main.append(heading, detail)
  container.replaceChildren(main)
}
