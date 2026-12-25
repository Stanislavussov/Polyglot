# Which plan or role a feature starts with is set in the admin panel, not in code

**Decision:** on **All Features** the superadmin moves a feature to another plan or role ("Starts with") and sets its number
on each plan. A dearer plan always has what a cheaper one has. What a plan sells (meanings, etymology, audio, voice, photo
translation, mentor) stays in `plan_feature_access`. Games and activities, which had no key, are in the setting
`feature_groups` (`{ snake: "plus", lesson: "role:tester" }`), only those that were moved; the rest start where
`defaultGroup` says. A sold feature kept to testers or admins is in the same setting and in no plan.

`resolveEntitlements` turns both into one set, so the bot and the website ask one place. On the website one hook
(`feature-guard.ts`) closes every route of a feature by the route's name in `ROUTE_FEATURES`.

**Why:** the owner asked on 2026-12-25 to move features between plans without a developer.

**Not movable:** translation, dictionaries, review, progress, notifications, friends, word of the day and the card template
(the base of the product; the extension has numbers only) and publishing word packs. Modes of a game go with the game.
The kids mode, free by an earlier decision of the owner, can be moved but starts Free. The starter video of the onboarding
stays whatever happens to videos.

**Rejected:** rows of `plan_feature_access` for every game and plan (a new game would be closed until somebody ticks it);
a table of its own (one small object, read with the other settings).

**Breaks if:** features must differ between plans in more than one direction, such as a game on Plus that Pro does not have.
