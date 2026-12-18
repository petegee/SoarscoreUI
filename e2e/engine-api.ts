// The engine's API from test code, signed in as a persona (e2e-foundations.md
// WI-1). Seeding through the API happens in the test harness only: the app
// under test is still a pure client (law 2) and every screen still sends one
// intent per action (law 5). Nothing here reaches the engine's database or
// the SoarScore2 tree (law 1).

import { createEngineClient, type EngineClient } from '../src/api/client'
import { ENGINE_PORT } from './engine.mjs'
import { tokenFor, type Persona } from './personas'

export const ENGINE_ORIGIN = `http://localhost:${ENGINE_PORT}`

/** The same typed client the app uses, acting as `persona`. */
export function engineAs(persona: Persona): EngineClient {
  return createEngineClient({ baseUrl: ENGINE_ORIGIN, getToken: () => tokenFor(persona) })
}
