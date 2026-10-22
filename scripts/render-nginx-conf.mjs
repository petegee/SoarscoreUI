// Renders nginx.conf for the production image (kanban engineering-rigour.md
// WI-2). The Content-Security-Policy names the engine and Auth0 origins, so it
// takes them from the same VITE_* build args that Vite bakes into the bundle:
// changing fly.toml's [build.args] changes both together.
//
//   VITE_API_BASE=… VITE_AUTH0_DOMAIN=… node scripts/render-nginx-conf.mjs <in> <out>
//
// Fails rather than render a policy with a missing or malformed origin.

import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/**
 * Fills the template's @NAME@ placeholders from the build args. Throws on a
 * missing or malformed value, or a placeholder it does not know.
 */
export function render(template, env) {
  const values = {
    ENGINE_ORIGIN: engineOrigin(env.VITE_API_BASE),
    AUTH0_ORIGIN: auth0Origin(env.VITE_AUTH0_DOMAIN),
  }
  return template.replace(/@([A-Z0-9_]+)@/g, (placeholder, name) => {
    if (!Object.hasOwn(values, name)) throw new Error(`unknown placeholder ${placeholder}`)
    return values[name]
  })
}

/** The engine's origin, from VITE_API_BASE (src/config.ts accepts a URL). */
function engineOrigin(raw) {
  const value = (raw ?? '').trim()
  if (!value) throw new Error('VITE_API_BASE is not set')
  let url
  try {
    url = new URL(value)
  } catch {
    throw new Error(`VITE_API_BASE '${value}' is not a URL`)
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`VITE_API_BASE '${value}' must be an http or https URL`)
  }
  return url.origin
}

/** Auth0's origin: auth0-spa-js calls https://<domain>. */
function auth0Origin(raw) {
  const domain = (raw ?? '').trim()
  if (!domain) throw new Error('VITE_AUTH0_DOMAIN is not set')
  // A bare host name (optionally with a port), so nothing can break out of the policy.
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?$/i.test(domain)) {
    throw new Error(`VITE_AUTH0_DOMAIN '${domain}' is not a host name`)
  }
  return new URL(`https://${domain}`).origin
}

function main() {
  const [input, output] = process.argv.slice(2)
  try {
    if (!input || !output) throw new Error('usage: render-nginx-conf.mjs <template> <output>')
    writeFileSync(output, render(readFileSync(input, 'utf8'), process.env))
  } catch (error) {
    console.error(`render-nginx-conf: ${error.message}`)
    process.exit(1)
  }
  console.log(`render-nginx-conf: rendered ${output}`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()
