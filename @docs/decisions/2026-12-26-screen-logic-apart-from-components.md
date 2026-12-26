# What a screen does is kept apart from what draws it

**Date:** 2026-12-26 · **Status:** accepted

## Context

The owner wants phone apps beside the website, one layer of logic for all of them, and above all easy upkeep. The site is
Vue: 257 components, many with their logic inside. The owner means to move the components to React later.

## Decision

The logic of a screen moves out of its component into `apps/web/src/client`, which knows neither Vue nor the browser.
Components only draw, and what ties them to Vue stands in a folder of its own (`vue/`), so the library can be swapped by
replacing those two folders (the owner's words: "so that I can simply swap the library"). What it needs from outside comes in through interfaces (ports), put together in one container (the
owner asked for dependency injection). It goes screen by screen, Review first, and nothing changes for the learner. It is a folder with a
checked border, not a package: it becomes one when a second app reads it.

## Rejected

- **Rewriting everything in React at once:** the site would stand still, and logic without tests would be rewritten blind.
- **A library for injection:** decorators and a registry for what one function call does, and errors only at run time.
- **A state library:** the few lines of `client/store.ts` do what both Vue and React need.

## Breaks if

New logic goes on being written in components: then the move never ends. The linter holds the borders for
every file but the ones it lists as not moved yet; that list may only get shorter.
