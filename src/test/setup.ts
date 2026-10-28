import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// findBy* and waitFor give up after 1 s by default. A whole app's first
// render can take longer when every test file runs at once on a busy machine,
// which failed the pre-push gate on whichever tests were slowest that run.
configure({ asyncUtilTimeout: 5000 })

afterEach(() => {
  cleanup()
})

// Browser APIs Mantine needs that jsdom lacks (mantine.dev, "Vitest" guide).
const { getComputedStyle } = window
window.getComputedStyle = (element) => getComputedStyle(element)
window.HTMLElement.prototype.scrollIntoView = () => {}
// The router's scroll restoration calls it; jsdom logs "Not implemented".
window.scrollTo = () => {}

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
})

// The auto-sizing Textarea listens for font loads.
Object.defineProperty(document, 'fonts', {
  value: { addEventListener: vi.fn(), removeEventListener: vi.fn() },
})

class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.ResizeObserver = ResizeObserver
