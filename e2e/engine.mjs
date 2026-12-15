// The SoarScore2 engine for the e2e suite (e2e-against-the-real-engine.md
// WI-1). Law 1: nothing is written into the SoarScore2 tree. The build goes
// to E2E_DIR with --artifacts-path, and the database and log live there too.
//
//   node e2e/engine.mjs build    build the engine from SOARSCORE2_DIR
//   node e2e/engine.mjs start    run it on E2E_ENGINE_PORT with a fresh database
//
// SOARSCORE2_DIR  the SoarScore2 checkout, read only. From the environment, else
//                 SOARSCORE2_DIR in .env, else the first of the usual paths
//                 (CANDIDATES below) that exists
// E2E_DIR         build output, database and log (default ~/.cache/soarscore-e2e)
//
// It runs under its own E2E environment with e2e/appsettings.E2E.json, copied
// into the build output: mock auth, the personas and CORS for the e2e
// dev server. The mock signing key there signs tokens only this throwaway
// engine accepts; Production refuses mock auth. Persona tokens go to the log
// (e2e/personas.ts reads them), never to the console.

import { spawn, spawnSync } from 'node:child_process'
import { copyFileSync, createWriteStream, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const ENGINE_PORT = Number(process.env.E2E_ENGINE_PORT ?? 5100)
export const E2E_DIR = process.env.E2E_DIR ?? join(homedir(), '.cache', 'soarscore-e2e')
export const ENGINE_LOG = join(E2E_DIR, 'engine.log')

/** SOARSCORE2_DIR from the git-ignored .env at the repo root, if set there. */
function fromDotEnv() {
  try {
    const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '.env'), 'utf8')
    const line = text.split('\n').find((l) => /^\s*SOARSCORE2_DIR\s*=/.test(l))
    const value = line
      ?.slice(line.indexOf('=') + 1)
      .trim()
      .replace(/^(['"])(.*)\1$/, '$2')
    return value ? value.replace(/^~(?=\/|$)/, homedir()) : undefined
  } catch {
    return undefined
  }
}

// Machines differ in the case of the checkout's path (Linux is case-sensitive).
const CANDIDATES = [
  join(homedir(), 'Source', 'SoarScore2'),
  join(homedir(), 'source', 'SoarScore2'),
  join(homedir(), 'source', 'Soarscore2'),
]
const SOARSCORE2_DIR =
  process.env.SOARSCORE2_DIR ?? fromDotEnv() ?? CANDIDATES.find((dir) => existsSync(dir)) ?? CANDIDATES[0]
const PROJECT = join(SOARSCORE2_DIR, 'src', 'Soarscore.Api', 'Soarscore.Api.csproj')
const BIN = join(E2E_DIR, 'bin', 'Soarscore.Api', 'debug')
const SETTINGS = join(dirname(fileURLToPath(import.meta.url)), 'appsettings.E2E.json')

function requireCheckout() {
  if (existsSync(PROJECT)) return
  console.error(
    `e2e engine: no SoarScore2 checkout at ${SOARSCORE2_DIR}. Set SOARSCORE2_DIR in .env (see .env.example).`,
  )
  process.exit(1)
}

function build() {
  requireCheckout()
  mkdirSync(E2E_DIR, { recursive: true })
  const result = spawnSync('dotnet', ['build', PROJECT, '--artifacts-path', E2E_DIR], { stdio: 'inherit' })
  process.exit(result.status ?? 1)
}

function start() {
  requireCheckout()
  if (!existsSync(join(BIN, 'Soarscore.Api.dll'))) {
    console.error(`e2e engine: no build in ${BIN}. Run \`npm run e2e:engine\` first.`)
    process.exit(1)
  }
  copyFileSync(SETTINGS, join(BIN, 'appsettings.E2E.json'))
  const database = join(E2E_DIR, 'soarscore.db')
  for (const file of [database, `${database}-wal`, `${database}-shm`]) rmSync(file, { force: true })

  const log = createWriteStream(ENGINE_LOG)
  const engine = spawn('dotnet', ['Soarscore.Api.dll', '--urls', `http://localhost:${ENGINE_PORT}`], {
    cwd: BIN,
    env: {
      ...process.env,
      ASPNETCORE_ENVIRONMENT: 'E2E',
      Soarscore__SeedCorpusDirectory: join(SOARSCORE2_DIR, 'tools', 'Soarscore.SeedData', 'json'),
      ConnectionStrings__Soarscore: `Data Source=${database}`,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  engine.stdout.pipe(log)
  engine.stderr.pipe(log)
  console.log(`e2e engine: http://localhost:${ENGINE_PORT}, log ${ENGINE_LOG}`)

  // Playwright stops this process when the run ends; take the engine with it.
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => engine.kill(signal))
  engine.on('exit', (code) => process.exit(code ?? 0))
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const command = process.argv[2]
  if (command === 'build') build()
  else if (command === 'start') start()
  else {
    console.error('usage: node e2e/engine.mjs build|start')
    process.exit(2)
  }
}
