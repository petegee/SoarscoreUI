// The app's URLs (kanban/in-progress/app-shell-and-navigation.md WI-2;
// docs/architecture.md §4). Code-based TanStack Router routes, typed end to
// end: a Link to a path or params that don't exist fails `tsc`.

import {
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
  type RouterHistory,
} from '@tanstack/react-router'
import {
  CompetitionOrganisePage,
  OrganisePage,
  ResultsPage,
  ScorePage,
} from './areas/AreaPages'
import { CompetitionLayout } from './competitions/CompetitionLayout'
import { CompetitionsPage } from './competitions/CompetitionsPage'
import { NotFound } from './shell/NotFound'
import { Shell } from './shell/Shell'

const rootRoute = createRootRoute({ component: Shell, notFoundComponent: () => <NotFound /> })

const competitionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: CompetitionsPage,
})

const competitionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'competitions/$competitionId',
  component: CompetitionLayout,
})

// A bare competition link opens Results, the one area everyone may use.
const competitionIndexRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: '/',
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/competitions/$competitionId/results', params, replace: true })
  },
})

const scoreRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'score',
  component: ScorePage,
})

const resultsRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'results',
  component: ResultsPage,
})

const competitionOrganiseRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'organise',
  component: CompetitionOrganisePage,
})

const organiseRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'organise',
  component: OrganisePage,
})

const routeTree = rootRoute.addChildren([
  competitionsRoute,
  competitionRoute.addChildren([
    competitionIndexRoute,
    scoreRoute,
    resultsRoute,
    competitionOrganiseRoute,
  ]),
  organiseRoute,
])

/** The router. Tests pass a memory history; the app uses the browser's. */
export function createAppRouter(history?: RouterHistory) {
  return createRouter({ routeTree, history, scrollRestoration: true })
}

export type AppRouter = ReturnType<typeof createAppRouter>

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter
  }
}
