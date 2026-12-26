# Components go to React, then to phones

**Date:** 2026-12-26 · **Status:** the order is accepted; one component layer or two is proposed, to be settled by a trial

## Context

The owner wants the web app as native phone apps, "ideally one" layer of components for all, and above all easy upkeep.
The logic no longer knows the library or the browser (`2026-12-26-screen-logic-apart-from-components.md`), so what is left
to replace is `vue/` and `components/`, and for a phone also `platform/` and `dom/`.

## Decided (owner)

1. Layers first, with interfaces handed in from outside, on Vue. Done.
2. Then only the components move to React.
3. The move is checked by the same pinned scenarios: they press a page by the names on it and know nothing of Vue but one
   `mount`.

## Proposed: one screen before all of them

| | Site in React, phones in React Native | One set of components in React Native (Expo) for all |
| --- | --- | --- |
| Components | two sets, kept in step by hand | one |
| Astro | stays, with its React plugin | probably goes: Expo builds the site |
| Site's look | carried over almost as it is | styles and markup written anew |
| Risk | upkeep doubles for good | the site itself may get slower or worse |

Try the second on Review, on the site and on a phone. If the site loads and reads no worse than now, go on with it; if not,
take the first. Review is a good test: it has a popover, sound, keys, a card that turns and an outbox.

**Astro is not in the way.** A page of it is ten lines that open `AppShell` with `client:only`, plus the head and the
picture of a page that is loading. None of it goes into a phone app.

## What the layers do not solve

- **Look:** Tailwind classes, sheets, menus and focus are the browser's. NativeWind carries over part of the classes.
- **Games drawn on a canvas or with WebGL** (the run, the slope) need a painter for the phone. Their rules
  are behind ports (`client/game-ports.ts`).
- **The device:** sound, the microphone, notifications, signing in and what is kept need a `platform/` of the phone.
- **The stores:** payments inside an app follow the rules of Apple and Google. Not looked into yet.

## Set aside

- **The site in a shell (Capacitor):** quick, but the learner still gets a web page, and the games would feel it first.
- **All screens at once:** the site would stand still, and a slip would show only at the end.

## Breaks if

Components start to hold logic again, or a screen is moved without its scenario passing on both sides.
