# Task 98 — A bottom menu the learner arranges

Status: **idea of the owner, later** · 2026-12-25

## Goal (owner)

- The photo must be close at hand. Today it is the camera button in the translate box; that stays for now.
- Later the learner chooses what stands in the phone's bottom menu: four or five places.
- Whole places only: Translate, Dictionary, Review, Games, Activities, Photo. Not a single game or activity.
- A choice is a list of ids, each linked to its place.

## The problem to solve first (owner)

Once people arrange the menu themselves, a new feature has nowhere to appear, and putting it in place of somebody's
favourite is not acceptable.

## Proposal (the developer's, not yet approved)

- **A learner's own choice is never changed by us.** Whoever has not arranged the menu gets our order, so a new place
  reaches them there. How many people that is decides how much the rest matters.
- **A new place is shown beside the menu, not in it:** a small mark on the menu button, and once a card "New: Photo" with
  two buttons, "Add to the menu" (the learner picks what it replaces) and "Not now". Said once, never again.
- **Everything is always in the side menu,** whatever stands at the bottom, so nothing can be lost by arranging.
- Photo in the menu opens the camera or the gallery at once, not a page with one more button.

## To check when it is built

- An id that no longer exists, or a feature the person's plan has lost, must not leave a hole.
- The choice belongs to the account, so that the phone and the installed app agree.
- German names fill a 320px phone with five tabs already; every new name is measured in every language.
- Rule in `@docs/agents/web-design.md` (Quick buttons): "neither gets a tab of its own" speaks of single games and
  activities, and stays true.
