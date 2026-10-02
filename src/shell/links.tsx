// Mantine components that navigate as router links, with the router's typed
// paths and params (TanStack Router `createLink`). They are real <a> elements,
// so a long-press or a middle-click works as it does on any link.

import {
  Anchor,
  Button,
  NavLink,
  type AnchorProps,
  type ButtonProps,
  type ElementProps,
  type NavLinkProps,
} from '@mantine/core'
import { createLink } from '@tanstack/react-router'
import { forwardRef } from 'react'

// Each takes its Mantine props plus the <a> attributes the router sets
// (href, onClick, aria-current and the rest).
type As<Props> = Props & ElementProps<'a', Extract<keyof Props, string>>

const AnchorElement = forwardRef<HTMLAnchorElement, As<AnchorProps>>((props, ref) => (
  <Anchor ref={ref} {...props} />
))
AnchorElement.displayName = 'AnchorElement'

const ButtonElement = forwardRef<HTMLAnchorElement, As<ButtonProps>>((props, ref) => (
  <Button component="a" ref={ref} {...props} />
))
ButtonElement.displayName = 'ButtonElement'

const NavLinkElement = forwardRef<HTMLAnchorElement, As<NavLinkProps>>((props, ref) => (
  <NavLink component="a" ref={ref} {...props} />
))
NavLinkElement.displayName = 'NavLinkElement'

export const AnchorLink = createLink(AnchorElement)
export const ButtonLink = createLink(ButtonElement)
export const NavLinkLink = createLink(NavLinkElement)
