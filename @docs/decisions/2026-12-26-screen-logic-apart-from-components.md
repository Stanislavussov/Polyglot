# What a screen does is kept apart from what draws it

**Date:** 2026-12-26 · **Status:** accepted

## Context

The owner wants phone apps beside the website, one layer of logic for all of them, and above all easy upkeep. The site is
Vue: 257 components, many with their logic inside. The owner means to move the components to React later.

## Decision

The logic of a screen moves out of its component into `apps/web/src/client`, which knows neither Vue nor the browser.
Components only draw, and what ties them to Vue stands in a folder of its own (`vue/`), so the library can be swapped by
replacing those two folders (the owner's words: "so that I can simply swap the library"). What it needs from outside comes in through interfaces (ports), put together in one container (the
owner asked for dependency injection). It is a folder with a
checked border, not a package: it becomes one when a second app reads it.

Every page has been moved, those that came with the same day's changes in `master` too; nothing was meant to change for the
learner. How a browser does things stands in `platform/`, and the page a component stands in (history, scrolling, the tab's
icon) in `dom/`; a phone app replaces these two as well. Whole pages are pinned: a scenario presses what is on a page by its
name, and its snapshot was recorded from the code before the move.

## Rejected

- **Rewriting everything in React at once:** the site would stand still, and logic without tests would be rewritten blind.
- **A library for injection:** decorators and a registry for what one function call does, and errors only at run time.
- **A state library:** the few lines of `client/store.ts` do what both Vue and React need.

## Breaks if

New logic is written in components again. The linter holds the borders for every file and has no list of exceptions; the
first exception added to it would be the way back. What comes next: `2026-12-26-components-to-react-then-phones.md`.
