// A document title per route (engineering-rigour.md WI-8): the page first,
// then where it sits, then the app — "Tama Ngata · Round 2 · Distance · Winter
// series · SoarScore". Names are the engine's, shown as they arrive (law 4).
//
// Only the page a route renders sets the title: an effect runs child first,
// so an ancestor setting one too would overwrite its page's. A layout adds its
// part through `TitleScope` instead.

import { createContext, use, useEffect } from 'react'

const APP = 'SoarScore'
const SEPARATOR = ' · '

/** The parts a layout adds after its pages' own, nearest first: a competition's name. */
export const TitleScope = createContext<readonly string[]>([])

/** The title for `parts`, skipping any not known yet. */
export function pageTitle(parts: readonly (string | null | undefined)[]): string {
  return [...parts.filter((part): part is string => !!part), APP].join(SEPARATOR)
}

/** Sets the document title while the calling page is shown. */
export function usePageTitle(...parts: (string | null | undefined)[]): void {
  const scope = use(TitleScope)
  const title = pageTitle([...parts, ...scope])
  useEffect(() => {
    document.title = title
  }, [title])
}
