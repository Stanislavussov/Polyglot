# A feature is switched off and on in the admin panel

**Decision:** **All Features** has a switch for every game, activity and sold feature, and for signing in with Google and with a
passkey. Off means nobody has it: not a paying customer, not somebody it was opened for, not a tester or an admin. The
switches are one setting, `feature_switches` (`{ snake: false }`; absent = on), apart from "Starts with", so a feature
switched on again starts where it did before. `withSwitches` in core closes them inside `getFeatureGroups`, so the bot, the
website and the extension follow without asking anything new. Passkeys start off (`DEFAULT_FEATURE_SWITCHES`).

**Why:** the owner asked on 2026-12-25 to hide passkeys, which work badly, and then for one place to hide and show things
without a developer.

**Always on:** translation, dictionaries, review, progress, notifications, friends, word of the day, the extension, and
signing in with Telegram, so that nobody is left without a way in.

**Rejected:**
- A flag system of its own: the page, the rule and the guard of the routes already exist.
- Admins still seeing what is off: it is easy to forget that nobody else has it. "Admins only" is there for trying things out.
- Showing a way to sign in to testers only: nobody is known before they are in.

**Based on:** no account in production had a passkey on 2026-12-25 (checked), so hiding them locks nobody out.

**Breaks if:** a feature must be shown to a share of people, or Google is switched off while some have no other way to sign in.
