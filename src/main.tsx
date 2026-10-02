import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { EngineProvider } from './api/EngineProvider'
import { AuthSession } from './auth/AuthSession'
import { readConfig, type AppConfig } from './config'
import './index.css'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

let config: AppConfig
try {
  config = readConfig(import.meta.env, { isDevBuild: import.meta.env.DEV })
} catch (error) {
  showConfigError(root, error)
  throw error
}

const queryClient = new QueryClient()

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthSession auth={config.auth}>
        <EngineProvider baseUrl={config.apiBase}>
          <App />
        </EngineProvider>
      </AuthSession>
    </QueryClientProvider>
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
  main.append(heading, detail)
  container.replaceChildren(main)
}
