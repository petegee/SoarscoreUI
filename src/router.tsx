// The app's URLs (app-shell-and-navigation.md WI-2;
// docs/architecture.md §4). Code-based TanStack Router routes, typed end to
// end: a Link to a path or params that don't exist fails `tsc`.

import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
  type RouterHistory,
} from '@tanstack/react-router'
import { CompetitionLayout } from './competitions/CompetitionLayout'
import { CompetitionsPage } from './competitions/CompetitionsPage'
import { LandingPage } from './competitions/LandingPage'
import { RouteError } from './shell/ErrorFallback'
import { NotFound } from './shell/NotFound'
import { Shell } from './shell/Shell'

const rootRoute = createRootRoute({ component: Shell, notFoundComponent: () => <NotFound /> })

// Opening the app lands on their entries in today's competition, else the list
// (competitor-shell.md WI-2).
const landingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: LandingPage,
})

const competitionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'competitions',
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

// Entering scores loads on first use too (score-capture.md
// WI-2): choose a task-round, then a pilot, then fill in the form.
const scoreRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'score',
  component: lazyRouteComponent(() => import('./score/ScoreHome'), 'ScoreHome'),
})

const scoreTaskRoundRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'score/$phase/$round/$taskRound',
  component: lazyRouteComponent(() => import('./score/TaskRoundPage'), 'TaskRoundPage'),
})

const scorePilotRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'score/$phase/$round/$taskRound/$competitorId',
  component: lazyRouteComponent(() => import('./score/PilotPage'), 'PilotPage'),
})

// Recording a dummy's flight (fill-open-dummy.md WI-4).
const scoreDummyRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'score/$phase/$round/$taskRound/dummy/$groupId/$label',
  component: lazyRouteComponent(() => import('./score/DummyPage'), 'DummyPage'),
})

// The competitor's own entries and own-entry form (competitor-shell.md WI-6,
// WI-7): the phone-first path straight to the person's own, unrecorded entries.
const enterRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'enter',
  component: lazyRouteComponent(() => import('./score/EnterPage'), 'EnterPage'),
})

const ownEntryRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'enter/$phase/$round/$taskRound',
  component: lazyRouteComponent(() => import('./score/OwnEntryPage'), 'OwnEntryPage'),
})

// Results load on first use as well (results-and-standings.md
// WI-3): the standings, then one task-round's results.
const resultsRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'results',
  component: lazyRouteComponent(() => import('./results/ResultsHome'), 'ResultsHome'),
})

const resultsTaskRoundRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'results/$phase/$round/$taskRound',
  component: lazyRouteComponent(() => import('./results/TaskRoundResultsPage'), 'TaskRoundResultsPage'),
})

const resultsDetailedRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'results/detailed',
  component: lazyRouteComponent(() => import('./results/DetailedResultsPage'), 'DetailedResultsPage'),
})

// A pilot's round-by-round breakdown, from a standings row
// (competitor-draw-and-standings.md WI-1, WI-6): any signed-in person may read
// it, as with the rest of Results.
const resultsPilotRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'results/pilot/$competitorId',
  component: lazyRouteComponent(() => import('./results/PilotResultsPage'), 'PilotResultsPage'),
})

// The competitor's own draw, centred on the person
// (competitor-draw-and-standings.md WI-1).
const competitionMyDrawRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'my-draw',
  component: lazyRouteComponent(() => import('./results/MyDrawPage'), 'MyDrawPage'),
})

// Standings is the Results page: an old /standings link lands there.
const competitionStandingsRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'standings',
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/competitions/$competitionId/results', params, replace: true })
  },
})

// The organiser's screens load on first use: most people never need them
// (kanban/tech-debt.md, bundle size).
//
// Prepare is a pathless layout route with its sub-pages under it
// (director-prepare-and-draw.md WI-1): the sub-menu wraps Details & settings,
// Field and Teams, and does not sit beside Draw, Run the day, Close or History.
const prepareRoute = createRoute({
  getParentRoute: () => competitionRoute,
  id: 'prepare',
  component: lazyRouteComponent(() => import('./organise/PrepareLayout'), 'PrepareLayout'),
})

const competitionOrganiseRoute = createRoute({
  getParentRoute: () => prepareRoute,
  path: 'organise',
  component: lazyRouteComponent(() => import('./organise/PrepareDetailsPage'), 'PrepareDetailsPage'),
})

const competitionFieldRoute = createRoute({
  getParentRoute: () => prepareRoute,
  path: 'organise/field',
  component: lazyRouteComponent(() => import('./organise/PrepareFieldPage'), 'PrepareFieldPage'),
})

const competitionTeamsRoute = createRoute({
  getParentRoute: () => prepareRoute,
  path: 'organise/teams',
  component: lazyRouteComponent(() => import('./organise/PrepareTeamsPage'), 'PrepareTeamsPage'),
})

const competitionDrawRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'organise/draw',
  component: lazyRouteComponent(() => import('./organise/DrawPage'), 'DrawPage'),
})

// The day as it unfolds: the master list of task-rounds beside the selected
// one's detail, and the rulings (director-shell-run-the-day.md WI-5).
const competitionDayRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'organise/day',
  component: lazyRouteComponent(() => import('./organise/RunDayPage'), 'RunDayPage'),
})

// A task-round's detail, on the same page with it selected.
const competitionDayTaskRoundRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'organise/day/$phase/$round/$taskRound',
  component: lazyRouteComponent(() => import('./organise/RunDayPage'), 'RunDayPage'),
})

// Printed score cards, one per pilot per task-round (score-cards-print.md WI-3).
const competitionCardsRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'organise/cards',
  component: lazyRouteComponent(() => import('./organise/ScoreCardsPage'), 'ScoreCardsPage'),
})

// Close: the final standings, the pending ties and Finalise
// (director-shell-run-the-day.md WI-5, WI-9).
const competitionCloseRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'organise/close',
  component: lazyRouteComponent(() => import('./organise/ClosePage'), 'ClosePage'),
})

// The engine's immutable log, for the organiser's audit
// (competition-event-history.md WI-4).
const competitionHistoryRoute = createRoute({
  getParentRoute: () => competitionRoute,
  path: 'organise/history',
  component: lazyRouteComponent(() => import('./organise/EventHistoryPage'), 'EventHistoryPage'),
})

// The global Organise area is retired into the list and the sidebar
// (director-shell-run-the-day.md WI-4): the URL redirects to the competitions
// list, which is now the landing.
const organiseRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'organise',
  beforeLoad: () => {
    throw redirect({ to: '/', replace: true })
  },
})

const newCompetitionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'organise/new-competition',
  component: lazyRouteComponent(() => import('./organise/NewCompetitionPage'), 'NewCompetitionPage'),
})

// The organiser's own pilot groups, across competitions (pilot-groups.md WI-3, WI-4).
const pilotGroupsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'organise/pilot-groups',
  component: lazyRouteComponent(() => import('./organise/PilotGroupsPage'), 'PilotGroupsPage'),
})

const pilotGroupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'organise/pilot-groups/$pilotGroupId',
  component: lazyRouteComponent(() => import('./organise/PilotGroupPage'), 'PilotGroupPage'),
})

// People and how they sign in, across competitions (link-sign-in.md WI-1, WI-2).
const peopleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'organise/people',
  component: lazyRouteComponent(() => import('./organise/PeoplePage'), 'PeoplePage'),
})

const personRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'organise/people/$personId',
  component: lazyRouteComponent(() => import('./organise/PersonPage'), 'PersonPage'),
})

const routeTree = rootRoute.addChildren([
  landingRoute,
  competitionsRoute,
  competitionRoute.addChildren([
    competitionIndexRoute,
    scoreRoute,
    scoreTaskRoundRoute,
    scorePilotRoute,
    scoreDummyRoute,
    enterRoute,
    ownEntryRoute,
    resultsRoute,
    resultsTaskRoundRoute,
    resultsDetailedRoute,
    resultsPilotRoute,
    competitionMyDrawRoute,
    competitionStandingsRoute,
    prepareRoute.addChildren([competitionOrganiseRoute, competitionFieldRoute, competitionTeamsRoute]),
    competitionDrawRoute,
    competitionDayRoute,
    competitionDayTaskRoundRoute,
    competitionCardsRoute,
    competitionCloseRoute,
    competitionHistoryRoute,
  ]),
  organiseRoute,
  newCompetitionRoute,
  pilotGroupsRoute,
  pilotGroupRoute,
  peopleRoute,
  personRoute,
])

/** The router. Tests pass a memory history; the app uses the browser's. */
export function createAppRouter(history?: RouterHistory) {
  return createRouter({ routeTree, history, scrollRestoration: true, defaultErrorComponent: RouteError })
}

export type AppRouter = ReturnType<typeof createAppRouter>

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter
  }
}
