// Types for build-id.mjs, which vite.config.ts imports.

export function gitHead(): string
export function resolveBuildSha(env: Record<string, string | undefined>, git?: () => string): string
export function buildId(
  env?: Record<string, string | undefined>,
  options?: { git?: () => string; now?: Date },
): { sha: string; date: string }
