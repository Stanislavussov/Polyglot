# Web Design Rules (`apps/web`)

Read before any visual change to the website. The owner's direction (2026-11-09):
simple, minimal, large — "broad strokes", sized like the Google Store
(https://store.google.com/ie/?hl=en-GB). Since 2026-12-23 the site follows Google's Material 3
(Expressive), like the landing page. Exact values come from the `@material/web` package (`labs/gb`), not from memory.

## Principles

0. **The goal is simplicity.** Every screen should be understood at a glance by someone who
   never read a manual. Prefer one plain, friendly sentence over numbers, intervals, counters
   and jargon ("Not reviewed yet", "Time to review", "You know this one well" — never
   "Interval: 3 d · Reviews: 2"). When a detail needs explaining, remove it instead.
1. **Large and calm.** Big type, generous spacing, few elements per screen. When unsure,
   go one step bigger and remove something rather than add.
2. **One explicit action, no noise** (owner, 2026-12-26). Each screen has one obvious main element (the word, the rating
   block, the primary button), and its button says what it does: "Review words", never "Continue" or "Start" where it is not
   clear with what. So:
   - one filled button (`.btn-primary`) on a screen; a second way to do the same is not put beside it, it stays where it lives
     (a game in Games);
   - a line that can be pressed needs no arrow when the button beside it does the same;
   - lines, dots, frames, captions and counters that change nothing the learner does are taken out;
   - a figure says what is left to do ("Words left: 10"), not a ratio to work out ("10 of 20").
   The rest is quieter or folded away. Before adding an element, name what it lets the learner do that nothing else on the
   screen does; without an answer it is left out.
3. **No decoration for its own sake.** No arrows, emoji, or ornaments as UI — in templates and in
   `web.*` strings alike. The one exception is a person's own emoji: a reaction to a friend's word. Icons come
   from `lucide-vue-next`; language flags only through `LangFlag` / `LangBadge`.
4. **Nothing jumps.** Opening a setting, saving, or reloading a card must not shift the
   layout. Settings open in a popover or sheet, never as an inline block that pushes content.
5. **Same thing, same look.** Reuse the shared component instead of restyling in place:
   `LangBadge` for a language label, `.card`, `.btn-primary`, `.btn-secondary`, `.field`,
   `.page-title` (every page's `h1`, no exceptions — the loading page draws it too), `BackLink` above a
   sub-page's title (it leads to where the learner came from, `lib/came-from.ts`; its `href` is only for a page opened
   directly, and an address is opened in place with `openAddress`, never a bare `pushState`), `LibraryRow` for a saved video or article, `BannerLine`, `BottomSheet`,
   `DaysBar` for days towards a reward, `RewardShelf` for the rewards (emblems, not cartoons:
   `AGENTS.md` rule 10).
6. **Appear and leave smoothly.** A block that comes or goes above other content (a banner, the
   greeting) sits in `<Transition name="collapse">` with `.collapse-box`, so what is below glides.
   Something the next visit will show again is remembered and drawn by the loading page
   (`ShellSkeleton`, BaseLayout's head script), like the page title.
   A side notice that loads on its own goes under the main content instead, where it moves nothing.
7. **One or two things on arrival** (owner, 2026-12-23). A page opens on what it is for and one next step.
   Captions that repeat the title, the placeholder or the button are left out; counters and rare actions wait
   until they matter (Remove on a review card shows after the answer, the visit's tally at the end of the round);
   detail folds under a `CardFold` (the Path). What was done (`DoneSoFar`: three figures, achievements) is on
   `/progress/`; `/path/` shows it only to whoever has no plan or studies freely.
   The way in is one row of screens, the same on the page and in the sheet (see The Ascent). Once the learner has set out on the
   day's plan, `PathBar` goes with them over the site (`lib/path-stage.ts`; not over the Path itself, the account, paying
   and the games) until the day is done or they put it away. A skill of the Path is a screen of the same page
   (`/path/?lang=en&skill=B2.2.1`, `PathScene`): the scene and its three aims, then the talk under them. No monster beside page titles.
8. **One banner at a time** (owner, 2026-12-26). Whatever asks for attention above a page goes through `SiteBanner`, in one
   place under the header; `lib/banner.ts` holds the order and says who has it. A new one is a line in that list, never a
   block of its own on a page.
   1. **Needed now**, on any page: no internet, a new version.
   2. **News, told once:** reminders moved to the app, a reward just earned (any page but Progress and the Path); on
      Translate only, reminders offered to the installed app and the second way to sign in (`lib/second-way.ts`).
   3. **Invitations**, on the start page only: the first steps (among friends too), the short route (`RouteOffer`), installing
      the app. One a visit: once it is answered, no other takes its place until the next visit. The route and the app, passed by
      on three days, rest for a week, and the next one gets its turn.
   4. **Nothing to say:** `BetaBar`, on every page but the onboarding while the site is in beta. It cannot be closed (owner,
      2026-12-24) and only gives its place up while something else stands there. It opens the feedback form (`ReportSheet`)
      in place. The sign-in page only says "beta", with no link: the form needs an account.

   The first two and the beta line are one line of one size (`BannerLine`), so changing places moves nothing; an invitation is a
   card, low enough on a phone to leave the page's own box on the first screen. The loading page keeps the room of the last
   visit's banner (`lib/banner-memory.ts`). Not counted: the bar of a test account and `PathBar`, which are tools.
   `PAGES=banners` of the visual audit walks through them all. Why: `@docs/decisions/2026-12-26-one-banner-at-a-time.md`.

## Colour

Material 3 colour roles, hand-set around one vivid blue. The primary is one blue fill (`#0A78CC`) with white text
in both themes; blue text and links read `primary-text` (`text-primary` maps to it), a darker blue on light and a
lighter one on dark, because no single blue passes AA both as a fill and as text on near-black. `secondary` is the calm
fill of tonal buttons. The accent is the M3 tertiary; danger and warning are M3's standard roles. A disabled primary is
the same blue faded into the surface (`primary-off`), not a different colour. Neutrals are plain greys and near-black.
The logo (`public/favicon.svg` and the PNG icons rendered from it) uses the same blue on navy. Every value lives in
`apps/web/src/styles/tokens.css`; components use the tokens only.

**Depth is tone, not lines or shadows** (the phone bar's edge is the one exception, see Quick buttons): `canvas` (the page, the phone's top bar) → `surface` (a card, the computer menu, the phone's bottom bar) →
`surface-muted` (a panel or chip on a card). `surface-overlay` is what floats: menus, sheets, popovers.

Contrast is WCAG AA and checked, not assumed: `pnpm --filter @polyglot/web visual` fails any text
under 4.5:1 (3:1 when large) and any control edge under 3:1 on every page, theme and text length.
`line` is M3's outline-variant, for dividers only; `control-line` is its outline, 3:1 on every surface, for the edge of
anything you type into or tick. Borders are 1px.

One build per kind of element, so screens read as one system:

- **Cards** (`.card`) — a filled card: 28px corners, no border, no shadow. A card you can press adds `.state-layer`.
- **Buttons** — pills. `.btn-primary` is M3's filled button, `.btn-secondary` its tonal one, `.btn-icon` the tonal icon
  button, `.btn-icon-danger` its red twin with a trash can for taking a word or a person away, `.btn-danger` the named one that
  confirms it, `.filter-reset` a text button. No border, no shadow, no lift: hover and press lay a tint of the text's own
  colour over the fill (`.state-layer`), and the corners tighten while pressed.
- **Fields** (`.field`, selects, `.composer`) — outlined, 16px corners (28px for the composer); focus thickens the
  outline and turns it primary.
- **Choices** — `.choice` tiles with a checkbox or radio, `.filter-chip` (via `ToggleChip` or `aria-pressed`) for chips:
  outlined, filled with the primary container and ticked when chosen. One setting that is on or off is a switch:
  `<input type="checkbox" role="switch" class="switch">`.
- **Floating** — `.menu` with `.menu-item` rows for menus, selects and popovers (level 2 elevation), `BottomSheet`
  (level 3). Only what floats has a shadow.
- **Notices, badges, word chips** — a flat fill: 16px corners for a notice, 8px for a word's chips (`.word-chip` for a
  synonym, `.word-chip-quiet` for an alternative), so a word never looks like a pill-shaped button.

Corners come from M3's scale only: `rounded` 4, `rounded-lg` 8, `rounded-xl` 12, `rounded-2xl` 16, `rounded-3xl` 28,
`rounded-full`.

**A word card has one icon-button size.** Remove, copy, the explore menu (`WordExploreMenu`),
the speaker (inline ones too) and card settings are all `.btn-icon` (36px, a 44px tap target),
icon only — the name goes in `title` and `aria-label`. Save is the one named button (`SaveButton`, 36px tall): its word
shows on every width, and beside it the language gives way (`LangBadge yielding`). The speaker for the word sits right after
its language, never after the headword. Every flag is a `LangFlag`: a square with a third of its
side as corner radius, 20px on cards.

Each section owns one of Google's brand hues (`hue-*` tokens, `apps/web/src/lib/hues.ts`):
Translate blue, Dictionary yellow, Review green, Games red, Activities violet, Progress red. The hue marks the
section in the sidebar and the phone tabs (a pill in the hue's soft tone behind the current one), and tints only the
*icon* of a secondary action (`BarAction.hue`); buttons, cards and text stay neutral. Colour never carries meaning alone: an
icon and a label always come with it.

The tiles of the Games and Activities pages (`LearnTiles`) show a moment of each mode instead of an icon: `GamePicture` for games,
`ActivityPicture` for the rest (owner, 2026-12-24: real pictures, not childish: deep tones, words first). All share one muted palette
(`styles/picture.css`): dulled tones, paper and one gold accent, no toys or emoji, kids mode included. A new mode needs one. Games are drawn from the game's own parts, so they follow the game;
the learner's monster is in both, small outside the games. Only the two painted in a canvas are photos, `public/games/run.webp` and
`slope.webp`: a 16:9 picture of the stage with the texts hidden, muted by `.photo`,
taken anew when its look changes. The landing page draws the same
pictures, so a picture that loads a new file from `public/` needs a link to it in `apps/landing/public/` and a line in `deploy/Dockerfile.landing`.

## Type scale — the only allowed sizes

| Class | Size | Use |
|---|---|---|
| `text-sm` | 17px | captions, buttons, badges, helper and meta text, every notice in a tinted box (limits, errors, warnings), a word's connotation note |
| `text-base` | 19px | all body text: examples, notes, explanations, etymology, chat turns (the `body` default) |
| `text-xl` | 22px | translation words, block titles |
| `text-2xl` | 26px | big numbers, section headings |
| `text-3xl` | 32px | page titles (`.page-title`), the headword on a card |

The screen of a game being played carries `.game-type`: the same classes give 15 / 17 / 20 / 24 / 30 there, so the text
leaves the room to the game (owner, 2026-12-26). A game's menu, results and word lists keep the sizes above.

`text-xs` (13px) is the navigation bar label and appears nowhere but `QuickNav` and the count on the menu button (`NewsBadge`). `text-lg` is not used. Extra sizes create the "every line a different size" look.
Never add arbitrary sizes like `text-[13px]`.
A headline never shrinks to fit: when its last word and button need more than a line, the button
moves under the word.

## Layout

- No horizontal scroll at any width. Which screens to check: "Every screen and platform" below.
- Tap targets at least 44px high (`min-h-11`) on phones.
- A sheet is as long as its content, up to `85dvh` on phones and `75dvh` from `sm` up, so the close control stays in thumb reach.
  One that holds a whole page (`FirstStepSheet`) takes `sheet-tall`: it grows until only a rim of the page behind is left.
  What inside a sheet depends on its height counts from `--sheet-gap`, never from a copy of these numbers.
- One width for every page (owner, 2026-12-23): `AppShell` sets it and centres it. A page's own `<section>` never narrows it
  with `max-w-*`: the page then stands crooked, to the left of the others.
- Page content aligns left like every other page; do not center one page alone.
- The review card is one thing to read, so its page stops at `max-w-4xl` (896px), still aligned left.

## The main action floats on a phone

The app is mobile first: on a phone the button that moves things on (start, play again, next, save) must not be lost at the top
of a result or under a long list (owner, 2026-12-25). It floats in a bar above the quick buttons, the way Save does on
`/monster/`, so the thumb presses one place again and again. **Not on every page** (owner, the same day), only where one of these holds:

- the same press comes round again and again: games, Review, expressions, picking words, the welcome steps;
- without it the one thing the page is for is off the screen: a form that starts or saves something, ending a recording.

A Save floats only once there is something to save. Pages for reading or browsing (a friend, the found phrases, a talk's review) have none. A wider screen keeps the button where the page put it, and so does a phone on its side, which has no height to spare.

- **`.page-action`** wraps the action of the whole page. It is always on screen, wherever in the page it is written, and the
  page gets room under it by itself. One per screen.
- **`.block-action`** wraps the action of one block of a longer page (the languages in Settings, a set of words). It floats
  while its block is in view and leaves with it: write it last in the block, as a direct child, since it sticks inside its parent.
- **`.floating-bar`** is the look of both, for a bar that floats on every screen (`/monster/`).

At most two short buttons in a bar, the main one last; the four grades of Review are the one exception. Notes, errors and rare actions stay in the page. Not for a chat box
(`ComposerCard`), a sheet (it has its own footer) or a game's board.

**Review's grades float too** (owner, 2026-12-25; `ReviewRating`, `.rating-bar`): the question and one row of four
grades, where "Show answer" was, so a whole round is played with the thumb in one place. Because they appear under the
finger, the second tap of a double tap is ignored both ways (on "Show answer" and on a grade), and the page scrolls so the answer, the word with its synonyms, stands above them. A wider screen keeps them right under that answer.

## Every screen and platform

The app is one website on every device: browser tabs, the installed app on iPhone, iPad and Android, and computers.
Every new or changed screen works on all of them; "it fits on my phone" is not a check.

- **Tablets are not large phones** (owner, 2026-12-23). They are held further away and turned often: what matters grows
  with the screen, and the room is used, not left empty round a phone-sized block. Check both ways up and split view,
  where an iPad gives the page a phone's width.
- **Sizes:** phones 320 to 430 wide, phones on their side (375 to 390 high), split view 507, iPad mini 744, iPad 820,
  iPad Pro 1024, each tablet both ways, computers 1440 and 1920. Exact list: `ALL_VIEWS` in the audit script.
- **Lay out by room, not by device.** Media queries ask for width, height and orientation, never the user agent.
  Low screens need their own rule: a phone on its side is wide *and* 390px high. Use `dvh`, not `vh`, for full height,
  and `env(safe-area-inset-*)` wherever something touches an edge.
- **Turning the device keeps everything:** no reload, no lost text, step or game.
- **Finger, mouse and keyboard** all work: nothing depends on hover, and nothing only on a gesture.
- **Two engines.** Every browser on an iPhone or iPad runs on Safari's. Look up support before using a new browser API,
  and give what is missing there (vibration, full screen, install prompt) a way to do without.
- **Run the audit** after every visual change, in both engines:

  ```bash
  VIEWS=all PAGES=<page> pnpm --filter @polyglot/web visual
  BROWSER=webkit VIEWS=all PAGES=<page> pnpm --filter @polyglot/web visual
  ```

  A screen that opens only by playing or clicking needs its own walk in the script, as kids mode (`kidsWalk`), "Feed the monster" (`feedWalk`), "Crack the code" (`lockWalk`), "Run by the phrase" (`runWalk`), "Word slope" (`slopeWalk`) and "Radio intercept" (`radioWalk`) have.
  WebKit on a computer is close to an iPhone, not equal: sound, the keyboard and the notch need a real device, and
  the reply says so when none was used.

## Scenarios to try on every UI change

What a still screenshot does not show. Go through the list for the screen you touched; a row that applies and is not
checked is named in the reply. A bug the owner finds on a device becomes a row here and a check in the audit.

**Every screen**

| Try | Must happen |
|---|---|
| Turn the phone or tablet over | Text, step, open sheet and scroll stay; everything still fits |
| Open the keyboard (tap any field) | The field and what it is about stay visible above the keyboard |
| Go through it by Tab, Enter, Escape | Every control is reached, Escape closes only the top layer, focus returns |
| Longest language, a 30-letter word, an empty list | Nothing cut off, overlapping or jumping |
| On a phone, look for the main action without scrolling, then scroll to the end | It floats above the quick buttons and covers nothing at the end (`bars` in the audit) |
| With a day of the Path under way, open the page and scroll it | The Path's bar, the page's own buttons, the dock and the header never overlap (`PATH_STARTED=1`, `watchClashes` in the audit) |
| Go through a day of the Path by its buttons alone, leaving it half-way in every stage | Each screen has one way on; coming back continues with the same card, words or scene (`pathDayWalk`) |
| Open it from two other pages, then directly by its address, and press the link above the title | It names and opens the page the learner came from, as they left it; opened directly, the section above (`BackLink`; `rulesWalk`, `pathStageWalk`, `came-from.test.ts`) |
| Look at the first screen for three seconds and say what to press | One answer, and its words say what will happen (`actions` in the audit: one filled button on the first screen) |
| Cover each line, icon and caption in turn | Something the learner needs is lost; what is not missed is taken out |
| Look for anything round, outlined or filled that does nothing when pressed | There is none: text that only informs is plain (`noFalseButtons` on the Path) |
| Slow network, then offline | A loading state, then an error with a way to retry; nothing typed is lost |

**Every popover, menu and sheet**

| Try | Must happen | Checked by |
|---|---|---|
| Open it from a button at the top, middle and bottom | Whole popover inside the visible screen, never cut or stuck to an edge | `pickerScenarios`, `visible-spot.test.ts` |
| Open it with the keyboard up, then hide the keyboard | It moves into what is visible above the keyboard, and back | `pickerScenarios` |
| Let the phone slide the page under the keyboard | It follows the visible part | `pickerScenarios`, `visible-spot.test.ts` |
| Open it by finger | The keyboard does not come up until a field is tapped | `pickerScenarios` |
| Phone on its side, 320px phone | The list inside scrolls and its first item can be tapped | `pickerScenarios` with `VIEWS=all` |
| Search or filter inside it | The field does not move while the results change | `pickerScenarios` |
| Pick an item; press Escape | It closes and the choice shows; Escape leaves the sheet under it open | `iconsWalk` |
| Open each first step on a phone and a computer | Nothing is cut off while the screen beside the sheet is free (`sheet-tall`) | `stepsWalk` |
| Drag something down inside the sheet (a sweet, a line over letters) | Only that moves; the sheet is not pulled shut | `stepsWalk` |

The emoji picker passes them in both its places: `VIEWS=all PAGES=icons,words pnpm --filter @polyglot/web visual`.
An iPhone's keyboard covers the page **without resizing it**: `innerHeight`, `dvh` and `position: fixed` do not notice.
Only `visualViewport` does, so a tall popover, or one with a field, takes its place from `lib/visible-spot.ts`. The audit
imitates that keyboard; the real one still needs an iPhone.

## Help with a word

Any foreign word on the site can be asked about where it stands (`WordHelp`; owner, 2026-12-26: "like the extension, only for all devices"):
selected anywhere, or tapped in a text one came to read. A small card by the word has its meaning in that sentence and Save.

- **A text to read** gets `v-bind="READABLE"` (`lib/word-help.ts`) on the element that holds the text itself: one tap is enough there, and
  the arrow keys and Enter do the same. A new reading text, example or line of a partner gets it; a question or a control does not.
- **Its `lang` must be right**: the learner's own language is left alone, and the word is looked up in the marked one.
- **No help in the level test**: `data-no-word-help` on whatever measures the learner.
- **The browser extension never opens its own card on our site.** Called there, it sends `polyglot-word-help` to the page, and this help answers.
- An iPhone shows its own menu over a selection, so the card stands under the word whenever there is room.

| Try | Must happen | Checked by |
|---|---|---|
| Tap a word, then another, then beside the text | The card moves to the new word, then closes; it never lies over its word or leaves the screen | `wordHelpScenario` |
| Focus the text, press an arrow, Enter, Enter, Escape | Next word, Save, saved, back in the text | `wordHelpScenario` |
| Select a word in an open sheet and save it | The sheet stays open | by hand |

## Do not make the learner wait for a save

A plain save, one whose answer nothing on the screen needs, is **optimistic** (owner, 2026-12-25): the screen shows it done at
once and the request follows by itself. No greyed-out list, no "Saving…".

- **What must still hold:** a refused save is taken back on the screen and named in a message, never lost in silence; leaving
  the page or closing the sheet does not drop it; doing it twice changes nothing.
- **Wait for the answer** when the next step needs it (the translation itself, a check of an answer), and always for money,
  signing in and deleting what cannot be brought back.

`saveNotifications` in `lib/settings-store.ts` does this for settings: changes go one after another, and a refused one is taken
back alone. `lib/background-saves.ts` does it for the words of a photo; what a page did not hear the end of is asked again on the next.

## Accessibility

A feature is not done until someone using only a keyboard or a screen reader can finish it.

- **Real elements.** An action is a `<button>`, a link is an `<a href>`; never a clickable
  `<div>`. A list of choices is a `<ul>`; a question with its answers is a group
  (`role="group"` + `aria-labelledby`) under a heading.
- **Every control has a name.** An icon-only button carries `aria-label` (and `title` on
  desktop); decorative icons and flags are `aria-hidden="true"`.
- **State is announced, not just painted.** A toggle uses `aria-pressed`, the current item
  `aria-current`, an open menu `aria-expanded`. A selected state shows an icon too, never
  colour alone.
- **Focus is visible and goes where the eye goes.** Keep the global `:focus-visible` ring.
  When a step, sheet or dialog replaces content, move focus to its heading (`tabindex="-1"`)
  or first control; when it closes, return focus to what opened it. Reka UI dialogs do this.
- **Changes are announced.** Errors use `role="alert"`; loading and results that appear in
  place use `role="status"` or `aria-live="polite"`.
- **Contrast and size.** Text pairs stay at WCAG AA from the tokens; tap targets at least
  44px (`min-h-11`); motion respects `prefers-reduced-motion` (already global — do not
  override it).
- **No page zoom on phones and tablets** — the owner's choice (2026-12-23): it broke the games'
  gestures. So text there cannot be enlarged by pinching: never go below the type scale. Zoom
  stays on computers.
- **Check it.** Tab through the whole flow once: every control reachable in a sensible order,
  nothing trapped, Escape closes what it opened.

## Long and short text

The same screen ships in 11 languages, and learners type their own words. A layout that works
only for the English string is broken.

- **Check at 390px** with the shortest and the longest locale for the strings you touched
  (German, Ukrainian and Kazakh run long; English and Czech short) and with a long user value
  — a 30-letter word, a sentence, an unbroken URL.
- **Nothing overflows or overlaps.** No horizontal scroll, no text under an icon or a button,
  no button pushed off the card. Rows that hold text use `min-w-0` on the text and
  `shrink-0` on icons.
- **Wrap first, cut last.** Body text and buttons wrap. Truncate (`truncate`) only a label
  whose full text is reachable elsewhere (a title, the next screen); never truncate a
  translation, an error or a button's only label.
- **Short text keeps the shape.** A one-word value must not collapse a card or make a
  button row jump; reserve space for content that arrives later.
- Screenshot the changed screen at 390px and 1440px before calling it done.

## Reuse before you build

- **Search first.** Before writing markup, look in `apps/web/src/components/` (and `word/`)
  and the classes in `tailwind.css` (`.card`, `.btn-*`, `.field`, `.page-title`). Use what
  exists; if it almost fits, add a prop to it rather than copying it.
- **Twice means shared.** A piece of UI needed on a second screen moves into its own
  component; do not paste it and restyle it in place.
- **One look per thing.** A language is `LangFlag`/`LangBadge`, a word is the word card kit,
  free text is `ComposerCard`, loading is `MonsterLoader`, a sheet is `BottomSheet`, a paid button wears `PaidBadge`, a link to a
  video is `YouTubeLink` (opens the YouTube app where there is one, the site otherwise), the moment of a video where a phrase is said
  is `VideoMoment`, a video
  is `VideoCard` everywhere (`VideoThumb` preview with the length, title, channel, one meta line, actions flush right), a YouTube video to choose is `FoundVideoCard`, a channel's round picture
  is `ChannelAvatar` (its first letter until there is one), a phrase found in a video or an article is
  `PhraseCard`, the bar and "Step 2 of 3" of any
  walk-through is `StepProgress` (the onboarding, the install guide), the language, bar and close button over a run of questions is
  `TaskProgress` (the level test, a grammar lesson), a meme is `MemePicture` (with its author and licence under it), one question with its answer and complaint is `StudyExercise`, a choice of one is `AppSelect`, of several in a field `AppChecks`, a tick row in a
  floating panel `MenuCheck`. A new
  shared component that others should reach for gets a line in this file.

## Word card kit (`apps/web/src/components/word/`)

Every card that shows a word is assembled from these parts. Do not hand-roll a headword, a
language label or a flag list.

| Part | What it draws | Props |
|---|---|---|
| `WordCard` | Card shell: default slot (top), `aside` (top-right actions), `body`, `footer` | `as`, `flat`, `padding` (`none`/`sm`/`md`), `iconColumn` |
| `IconRow` | The shared layout: icon column + content. Everything below is built on it | `align`, `iconColumn` |
| `WordHeadline` | Emoji + word; `after` slot for sound and chips | `text`, `emoji`, `size` (`md`/`lg`/`xl`), `tone`, `as`, `reserveIcon`, `variant` (`plain`/`chip`) |
| `TranslationLines` | Flag + text per translation | `lines`, `size` (`sm`/`base`/`xl`) |

Sizes and tones live in `apps/web/src/lib/word-card.ts` and map only onto the type scale above.
`WordCard` passes `iconColumn` to every `IconRow` inside it, so the emoji and the translation
flags stay in one column. Every language label on a card — the word's own and each translation
section — is `LangBadge` (flag and name, no frame, 36px tall to line up with the buttons).
What a card offers beyond the word (etymology, the mentor, clarify) is `useWordExplore` with
`WordExploreMenu`, `WordEtymology` and `WordExplorePanel`, on every card. Etymology sits with the word's own meaning,
above the other languages. Everything that expands on a card is a `CardFold`: a full-width row
with its name on the left and a chevron on the right, on its own tonal panel, or `plain` inside a panel that is already there.
The name says what is inside ("About this word", "Etymology", "Details"), never "Show more". Never a `<details>` styled in place.
**A review answer is the translation and its synonyms, nothing more** (owner, 2026-12-26): they sit on one tonal panel, so
it is clear where the answer ends, and the rest waits folded in named rows: "Details" of the translation, "About this word"
(its meaning, the note, examples), "Etymology", "Other languages".
How a word lands (`ConnotationNote`) is a muted line with a small amber icon, never a warning box: it is advice, not an alarm.

```vue
<WordCard as="li">
  <div class="flex items-center gap-2"><LangBadge :code="item.sourceLang" /><SpeakButton … /></div>
  <WordHeadline :text="item.original" :emoji="item.emoji" size="md" />
  <template #aside><WordExploreMenu :explore="explore" /></template>
  <template #body><TranslationLines :lines="translations" /><WordEtymology :explore="explore" /><WordExplorePanel :explore="explore" /></template>
  <template #footer>…buttons…</template>
</WordCard>
```

The translate card is `TranslateCard`: the page owns the word, `useWordExplore`, `useCardDetails` and `useCardSave`, the
card draws them all. A new action goes into the card.

The translate card ends with a quiet "Customize" text button that opens the card template (`CardTemplateSheet`, the
same `TemplateChoices` as in Settings). A part turned off leaves the card at once; one the card was made without needs
a new translation, and the sheet says so before offering it.

## Row actions (`ActionRow`, `ActionMenu`)

A word in the dictionary list shows its actions in one line (owner, 2026-12-24: not behind a "⋯" while they fit):
`ActionRow` draws a `BarAction[]` as `.btn-icon`s on the left, "Open" (`.btn-card`) stands bottom-right under a
right-handed thumb. Remove comes first, the furthest from Open. An action with `children` opens a menu. The line
never wraps: what does not fit its measured width folds under a "⋯" at its end, the rarest first. Where there is no room for icons (a person's row), `ActionMenu` folds the same `BarAction[]` under
a "⋯", the destructive action last. A toast confirms what gives no other sign (Copy).

## Paid features (`paid-features.ts`, `PaidBadge`, `PaidFeatureSheet`)

A paid button always shows its own icon and stays quiet. An icon alone only turns grey; its name and tooltip say "Paid
plan". A row or a button with words ends with a thin grey gem (`PaidBadge`). Never a filled or coloured mark: beside every
word it read as an advertisement. Never a bare lock: it does not say what is being pressed. Pressed, it opens one sheet, `PaidFeatureSheet`, with
the features against the plans and the pressed one first and highlighted. There a feature is one word with an info
icon, and a tap explains it in a popover; the learner's own plan is the tinted column.

No component decides what is paid. Three places do, and each is data:

| Question | Where |
|---|---|
| Which plan has the feature, Free included | `plan_feature_access`, and the plan's video allowance; edited in the admin panel |
| May this person use it (plan, role, personal opening) | the server, as `access` in `/api/me`: `ok`, `locked` or `off` |
| What each state looks like and does; a feature's icon and name | `FEATURE_GATES` in core (`@polyglot/core/paid-features`), `PAID_FEATURES` in `lib/paid-features.ts` |

- **A component that is one paid feature** takes `access` (`PaidFeatureProps`), emits `locked` with its own id
  (`PaidFeatureEmits`), and gets both from `usePaidFeature`: it draws `gate` and sends every press through `press`.
- **The place that shows it** passes `@locked="showPlansFor"`; `AppShell` holds the only sheet.
- **A list** (a menu, tiles) puts `feature` on its entry and asks `needsPlan(entry.feature)`.
- **A new paid feature** is an id in `packages/core/src/modules/entitlements/paid-features.ts`, a line in
  `PAID_FEATURES`, a label in the locales, and its plans in the admin panel. The first two do not compile apart.
- The gem is a hint; the server checks again. A `feature_locked` answer goes to the same sheet (`lockedFeature`).
- What every plan has, each its own number of, is a line in `COUNTED_FEATURES` (translations, the browser extension).
- The browser extension looks the same, from the same `FEATURE_GATES`. It has no sheet of its own: "See plans" opens
  `/plan/?feature=<id>`, and the site shows the sheet at that line.
- A spent limit is not a lock: it comes back by itself, and is said beside what was pressed.

## Settings list (`SettingsRow`)

Settings opens on the languages; every other setting is a `SettingsRow` in one card: icon, name, what is set now
(when a word says it), and a `BottomSheet` with the setting itself. A row without a slot acts at once (Install the app).
A new setting is a new row, never a new card on the page.
The reminders (`NotificationSheet`, the same sheet from Settings and from the first steps) save each change as it is made and
end with **Done**, not Close (owner, 2026-12-25): "Close" left people unsure whether anything was saved. They come through the bot,
so the row and the first step are only for a learner with Telegram (`reminders` in `settings-store.ts`, `remindersOffered` in core).
`GoalLevels` (the level to reach, one select per learned language, saved at once) stands in its row; the welcome steps ask the same in
words (`LEVEL_ANSWERS`), as few newcomers can name their level in letters.

## Text input (`ComposerCard`)

Every free-text box (translate, asking about a word, the mentor, the grammar check) is a
`ComposerCard`, shaped like a chat app's: one rounded box that grows with the text, icon tools
on the left (`tools` slot), Clear, and a round send button on the right; Enter sends. It always sits in
the page flow, never docked to the keyboard. A long request offers Stop in the send button's place
(`cancellable`). Errors, limits and questions about what was typed go in its `notice` slot, under the box.

The translate page's box has three modes (translate, mentor, check — `ModeMenu`). All three share one
frame in `TranslateView`: an action row (`min-h-11`: history on phones, "New topic" for the mentor),
then on desktop the greeting while the mode is empty, then the box. So the box never moves when the
mode changes; the visual audit checks this.

The row above the box holds the word of the day on its left (`WordOfDay`, translate mode only): one quiet line in a height that
is always held, so it can arrive late. A tap opens a `BottomSheet` with the word, its
translations, meaning, an example and Save.

## A photo, translated or for words (`PhotoSheet`)

The camera button in the translate box opens a `BottomSheet` with two icon tabs over one photo, each asking the AI only when
first opened. Under the photo is always the same content as a list: the keyboard's and screen reader's way in, and what is
left when a text could not be placed.

- **Translation (`PhotoTranslation`, Plus and Pro):** the photo with each text painted over by its translation, in the colours of the
  original (`lib/photo-overlay.ts`). While it is read, a light passes over the photo; then each translated place
  lights up once, so the learner sees what was translated. A one-line text may take the clear paper beside
  it, never a price or another text (`roomAround`, `above`). An eye button shows the original.
  In the list under it each pair is one soft block of 17px text: the translation in bold, the original muted, each after
  its flag. The language stands at the left of the header: a tap
  opens `LanguageSearch` with every language, the learner's own first. "Is it Turkish?" stands above the photo, once per
  language and again only when a text fits several (`usePhotoTranslation`).
- **Words (`PhotoWords`, every plan):** the useful words marked and translated, the same words as `ToggleChip`s, one Save
  button. Labels never cover each other (`placeLabels`); one without room is only in the list.
  **Taking words works as selecting text does on a phone** (owner, 2026-12-25): a tap or a double tap on any printed word takes
  it, the handles at its ends stretch it to a phrase (`PhotoHandles`), a mouse sweeps over the words. `PhotoPick` stays at the
  bottom with what is taken, its translation and the neighbouring words to add: the way for small print and a keyboard. A second
  tap on the word held now lets it go; the second tap of a double tap never does. The word is the one under the
  finger's `pointerdown`: a phone moves the click to the nearest handle, and in small print another word stands there. A phrase stays inside its paragraph and under six
  words (`photo-selection.ts`). Paragraphs and columns are found from where the words stand (`photo-layout.ts`): Tesseract joins
  columns side by side into one line. While something is held, the labels of the offered words are hidden.

Two fingers zoom the photo alone, in both tabs (`PhotoStage`, up to 5 times): the page does not zoom on a phone, and small print is
too small to aim at. The button does the same for one finger, a mouse and a keyboard.

On Free the sheet opens on the words, and the translation tab wears the gem and opens the plans.

## Quick buttons (`QuickNav`)

Phones show M3's navigation bar (`MobileDock`) on every page, five tabs with an icon over a one-word name: Review,
Dictionary, Translate, Games, Activities. The current tab's icon sits in a pill. Translate, the main action, stands in the
middle, and that is its only emphasis: no outline or other mark of its own (owner, 2026-12-25). Keep the names to one short word in every language.
The bar's top corners are rounded (28px) with a hairline and an upward shadow (`shadow-dock`): the owner's choice over
M3's square, flat bar; without the edge the curve vanishes against a white card scrolling under it.
Each tab is as wide as its name plus an equal share of the rest (`flex-auto`): five equal columns cut the longer names off.
Five is the most M3 allows, and German fills a 320px phone: measure every language there before renaming a tab.

Games and activities are two places, and neither lists the other's modes (owner, 2026-12-24). Games opens the games' page;
Activities opens `LearnSheet`, a sheet over the page with every activity as a row. A new game is one entry in `GAMES`, a new
activity one in `ACTIVITY_GROUPS` (`lib/learn-modes.ts`); neither gets a tab of its own.
Desktop shows neither the panel nor the tabs. Every tab and menu item has its own icon: two places never share one.

## Side menu (`NavList`, `lib/nav-menu.ts`)

One menu for the desktop sidebar and the phone drawer, in three groups with a heading each: every day (Translate, Dictionary,
Review, Games, Activities), you and friends (My monster, Friends, the Path or Progress), account (Settings, Plan with its name). A thin line with room around it parts the groups, folded or not, and the headings are
quieter than the lines under them (`MENU_GROUP_DIVIDER`, shared with the loading page). Whatever a learner may want to
find has a line here: the monster and the friends behind the avatar went unnoticed (owner, 2026-12-24). The dock's five
pages are in the drawer too: new learners looked for them there. Games opens the games' own page
(`GamesView`), Activities the page of everything else (`LearnView`), both drawn with `LearnTiles`. They are plain links like every
other line, with no list unfolding under them; a game lights Games, any other mode Activities (owner, 2026-12-24).

The button at the foot (`UserMenu`) shows the name, the plan and three dots, with no caption saying "more" (owner, 2026-12-25;
screen readers still hear it), and keeps only the rare things: the extension, installing the app,
a promo code, feedback, signing out. Nothing but the plan's name stands in both.

The plan's name is never guessed: while `/api/me` is unknown both places leave it out, as "Free" there told a paying learner
their plan was gone (2026-12-25). How it stays true to the plan page: `architecture.md` → Paid features.

News from friends (`lib/friend-news.ts`: friend requests, unseen words, dictionary invitations) is a count on Friends, and a
`NewsBadge` with the same number where Friends is out of sight: on the phone's menu button and on the folded sidebar's icon. How the numbers stay fresh:
`architecture.md` → Friends.

## Word games (`SnakeView`, `SnakeBoard`, `FeedView`, `FeedStage`, `RunView`, `RunStage`, `SlopeView`, `SlopeStage`, `LockView`, `WordLock`, `CodeLock`, `RadioView`, `RadioSet`)

Games live on their own page (`GamesView`). On the tiles of the games that play the learner's own words (snake, feed, explain) one line says how
many wait for review, or whose words they are when none do (`lib/own-words.ts`); its place is kept until it is known. They wear the app's own parts — `.card`, `StepProgress`, `LangBadge`,
the buttons — and outlined tiles like every other pickable thing. The snake's body lies *under* the tiles and shows only
in the gaps, so it never covers a letter; its eyes sit on the top edge of the last tile. The built word and every
message share one fixed-height row above the board, where the playing hand does not hide them.
Tiles are capitals, but the built word is written as in the dictionary ("das Haus", never "das HAUS").
Help never costs work: a hint keeps the letters that are right, and each further press puts the shown tile in place.
Wherever the app shows or suggests a word in a studied language, it can be saved to the dictionary right there, in every part of the app (owner, 2026-12-25).
After a game every word or phrase that is not in the dictionary has its own Save on its row (`GameSave`), in every game: hidden behind a
tap on the word, it was not found (owner, 2026-12-24). Pressed, it stays and says "Saved". `GamePhrases` lists what a game with phrases of its own brought.
Every game ends with one quiet step beside "Play again" (`GameNext`, the rule in `lib/game-next.ts`): back to the day's plan it was opened from, else
the missed words in another word game, else another game open to the learner. Never an activity, and never more than one.
Nothing makes the learner wait: a finished or skipped word leaves by itself, sooner on a tap, and stays only while it is open.
On the board a quick flick up or down scrolls the page; a finger held a moment, or moved sideways, spells
(`board-gesture.ts`). The board still shrinks until the whole game fits between header and dock.
"Feed the monster" is the one painted screen: `FeedScene` and the sweets use the `scene-*` and `candy-*` tokens, which only
kids mode borrows. The scene is greyed and its sky empty: sweets fall through all of it, so a sun or a moon ends up behind a
word. Day or night there is the learner's own choice (`SceneTime`), whatever the site's theme: `data-theme` on the game pins it.
One language per game unless the learner picks "All mixed":
`FeedLanguages` shows that choice before a game and after it. Three ways feed a sweet: a tap, a
drop on the monster, a flick down; let go elsewhere, it floats back. Digits answer by the key's place, not its character.
A race against time always has a way out: "No hurry" and `prefers-reduced-motion` both keep the sweets still. The
game is played inside its card on every screen, never full screen (owner, 2026-12-24: only kids mode covers the screen);
the stage takes the height left between header and dock. A level is passed when the monster is full (`goal` in the
engine); a miss costs a star, never the game, unless the learner turned "Three lives" on before it: then hearts stand in place of the stars.
The asked word is said after every answer, right or missed, and nothing waits for it.
Before a game `FeedWay` offers "Read" or "Listen". By ear the monster says the word and the sweets are meanings: no answer is taken
before the word sounds, no time runs until it is over, and the button that repeats it stays all the game. A word that cannot be heard (sound off, a load that
failed or took five seconds) is shown in writing. After an answer the word stands there with its meaning; only a miss repeats it. Without
pronunciation in the plan "Listen" wears the gem and opens the plans, and the game is read.
Level and stars are kept on the device. The timer never runs in a hidden tab or behind an open menu.
Every other game shares `GameLanguage` (the language badge opens the choice), `GameWord` (a played word opens its card: sound,
translation, save), `GameHistory` (a fold under the game with every word played on this device, up to 200) and `WordGameSettings` (whether that card shows the translation at once).
"Explain it to the monster" (`ExplainView`) is an ordinary card: the word, the monster with its speech bubble (the only status
line) and `ComposerCard`, whose placeholder is a way to begin. The bubble's first words name the language to answer in, with its flag. Every judged answer,
guessed or not, ends the word: the learner's text (`TalkTranscript`), then words from the monster: the verdict with one guess; one better word
("Instead of X:", never a word they already used); how a dictionary puts it; one short sentence with the word; two words that make this one easier to describe. Each word is one line: the word, a small
round blue Save (`SuggestedWord`), its translation. No explanations of the difference: that was "too many words" (owner, 2026-12-25). Never grammar
or punctuation: dictation makes slips of its own (owner, 2026-12-25). Then only "Next word". One description and one answer a word, no chat under it: the owner asked that it never grows (2026-12-24).
The box empties on sending, but a text not judged yet comes back when the page is opened again; the save button stands by the word. Voice and typing work as everywhere else.
A judged word is said aloud, with `GameVoiceSwitch` beside the language. After the game the words nobody guessed stand first.
"Run by the phrase" is the one 3D screen, with the same card rule. Its scenery paints with its own colours
(`lib/phrase-run/scenery`), the same in both themes, since WebGL reads no stylesheet; every text and button over it uses the
tokens. It must look like Polyglot Monster and no other runner (owner, 2026-12-25): a paved way instead of rails, stacks of books instead of
trains, a pencil and a ruler as barriers, the monster's head on the coins. The monster there is the learner's own drawing, cut out flat: the owner turned down a rounded one (2026-12-24). Cities on
the way belong only to the languages being learned, shown by one small flag and no names, and alternate with nature, so nobody takes
the flag for the language of the answer. One press up is enough for everything: a short jump, or a high one when a stack of books is next in the lane (owner, 2026-12-24); the first run teaches each
movement while time waits. The time to choose a word is the same however fast the run gets, and longer in a calm run: the game teaches words, not reactions (owner, 2026-12-24). A sound button stays in sight for the whole run and silences everything in one press (owner, 2026-12-24). Before a run the learner ticks what to practise in one field (`AppChecks`; owner, 2026-12-24), each topic with an example under its name. The mode shows only to those who learn English, the one language it has phrases in.
In onboarding it is three phrases with the lessons (`WelcomeRun`, `short` in `phrase-run/run.ts`). **The games of onboarding are silent until the learner turns the sound on** (owner,
2026-12-26), by a switch of their own (`soundOn` in `use-welcome.ts`) that leaves the setting of the games outside alone.
"Word slope" is seen from the side, at sunset, and never asks to pick one of several words: that read as a second run (owner,
2026-12-24). There is one hero, the skier (owner, 2026-12-24). They hold one word and slide on by themselves; the only move is a
jump, which catches the word that comes, and letting it go by is the other answer. Caught words trail behind as lanterns; a wrong
one breaks the tail. It trains only words that stick together, phrasal verbs or collocations. A new pair is first shown and asked
for later in the same ride. Words with a single partner (draw a conclusion) are held too, at most two in a ride. Everything is written, so it plays in full without sound (owner, 2026-12-24). The time to decide never
shrinks, and a jump pressed at any moment of it reaches the word. In `slope-pairs.json` the wrong words must not fit the meaning at all,
not merely sound worse: a family's strangers are taken only from them.
A game drawn in a stage takes its frame from `.game-stage`, `.game-plate`, `GameStatus`, `GamePaused` and `useGamePause`.
"Crack the code" (`LockView`, `WordLock`, `CodeLock`) trains what no other game does: understanding connected sentences and what
follows from them. A game is five locks: four of the twelve small riddles (who, what, where) and
one with digits. A riddle does not come again while others are left; the device remembers which were told. One that was solved ends with a sentence of its own. On a riddle's lock all the words stay in sight, because it is solved by ruling them out; digits turn on dials by
arrows, a finger, the arrow keys or a typed digit. Both are the same steel padlock (`LockBody`). Tries are not limited: a wrong code
points at the first clue it breaks. Translations open one by one, the words on the lock by a button of their own; asking for
either is help, and those locks come back at the end as clues to remember. Every clue of a riddle has a `SpeakButton`; its place is taken from
the row's gaps, so that the lock does not move further down a phone. After the game the words of the riddles stand under the choices for the
next one, each with its own Save and sound: those of the locks that needed help in sight, the rest in a fold. A new sentence must need understanding, not
one known word, and numbers in a clue are always words.
"Radio intercept" (`RadioView`, `RadioSet`) is a steel receiver in an ordinary card. The knob turns by a finger, the arrow keys or the
buttons beside it, and each of them alone catches every wave; there is no hurry and no fail. It plays in full without sound: the bar shows
the way and the phrase is put together from its translation, also when one recording did not load. A wrong word is struck out, never
counted; the end names no score, only the phrases to remember. Every word of a caught phrase saves on a tap (the chip's own mark says so).
A right answer turns its panel green with a large tick; an opened answer stays grey (owner, 2026-12-26: success was not seen).
On a phone a caught wave leaves only "Listen" and "Slowly" of the receiver, or the words would not fit the screen.
A sentence put together from words is `SentenceTiles` everywhere (the lessons use it too).
The rules come from `@polyglot/core/word-snake` and `@polyglot/core/word-feed`, the engines the web may import (`architecture.md`).

## The monster

Everywhere the app shows its monster it shows the learner's own one, if they built it: draw it with `MonsterBody`
(inside a scene) or `MonsterFigure` (standing still), never with a copy of its shapes. A mood is the `face` prop, not a new
drawing. It is glad with the learner or thinks; it is never sad, ill or angry with them. `monster-*` colours belong to it alone.
Another person is shown by `PersonRow`: their monster, nickname and the actions.
`/monster/` is where it is built. One floating Save bar (`.floating-bar`) serves the monster and the nickname together, with a small live monster on phones.
No piercings or anything else a parent would mind: children build monsters too. A random monster wears one or two extras and nothing
unfriendly (`randomMonster`). A monster in the static page carries `data-prerendered` (`lib/prerendered.ts`), so the
app's one never flashes before the learner's.
The logo beside the app's name (`BrandMark`) and the browser tab's icon (`showTabIcon`) are the learner's monster too, on the
logo's navy tile. Signed-out pages and the installed app's icon keep the app's own.

## Kids mode (`KidsView`, `KidsStage`)

Free for everyone, with no limit, on every plan (owner, 2026-12-24).
The grown-up's page (`KidsView`) is an ordinary page, the child's screen
(`KidsStage`) covers everything as a modal dialog. On it nothing can be lost and there
is no clock. Nobody is asked their age (owner, 2026-12-25): everyone begins with sounds and pictures, three lessons
without a miss bring written words, three more bring spelling, and two lessons with many misses lead a level back
(`grown` in `lib/kids-lesson.ts`). The only way out is `HoldButton`, held for two seconds.
It sits on the right, since an iPad in full screen puts its own cross over the left corner, and counts down in the
middle of the screen, where the finger does not cover it.
Letters and pictures there are drawn as large as the screen allows, the one exception to the type scale; it borrows the
`scene-*` tokens from "Feed the monster" and owns `kids-*`. Pictures are Microsoft's Fluent Emoji (flat, MIT) as files
in `public/kids/pictures`, never the phone's own emoji; what must take any colour is drawn in `KidsPicture`.
A child must succeed: a wrong picture fades out of the question until the right one is left, a missed thing is asked for
again more easily in the same lesson, and a lesson opens with two familiar things and ends with the best known one.
`lib/kids-memory.ts` brings things back after 1, 3, 7, 16 and 35 days. `lessonOf` decides what a lesson is: the first of a
day always brings something new, the others only while little waits to be repeated. Lessons stay under 15 steps. One left
halfway, or lost with the browser, goes on the same day where it stopped; on another day its things are asked for, not
shown again. After the third lesson of a day the monster falls asleep: the way on is still there, but small and still.
Music plays behind (`lib/kids-music.ts`), another tune each lesson, much quieter while anything is said, and stops when
nobody answers. The parent turns it off on the page or by the note beside the cross; the voice stays. The tunes are our
own, played by `scripts/kids-music.ts`.
Every question is heard, at every level: who reads their own language does not read English yet, so a written word is
never asked in silence (owner, 2026-12-24). A new word is said twice; its picture says it again, only the arrow goes on.
The pace is `PACE` in `lib/use-kids-game.ts`, one row per level: silences to look, to say a word along and to rest after the
joy. At the first level it should feel a little too slow to a grown-up, and a tap counts only after the word was heard.
Nothing on the child's screen has a frame drawn on answering: the right tile turns green, a hint yellow, as a whole. All
that moves keeps a layer of its own (`will-change`), or Safari leaves scraps of its edges behind.
A right answer first repeats the word alone, then comes the fun: `KidsBurst`, a silly move of the monster and one of
`KIDS_SOUNDS` behind the praise. The next sticker stands as an outline at the end of the progress bar. The sounds are our own,
drawn by `scripts/kids-sounds.ts`: never a cartoon's.
One voice, the monster's, with nothing to choose (owner, 2026-12-25). It says the English to learn, and everything else in
the child's own language, praise included (`lib/kids-lines.ts`), always the same few lines. `scripts/kids-lines.py` records both. At the first level it says what to do before every new question. Its language is the parent's own until the parent picks one.
The lessons are one list, `lib/kids-content.ts`. After adding to it, record the new clips with
`scripts/kids-lines.py <folder> words` and listen to them; a test fails while a clip or a picture is missing. Recorded something anew under
the same name? Raise `KIDS_SOUND_VERSION`, or the saved copy plays once more.
Nothing about the child leaves the device: no account, no requests, progress in `localStorage` only.

## Sign-in buttons (`SignInButtons`)

Every place that signs in or adds a way to sign in (the login page, Settings → Ways to sign in)
uses `SignInButtons`: Telegram first, then Google, stacked, equally wide, one style
(`.provider-btn`, `provider-*` tokens, after Google's branding guidelines): a 40px pill, the
provider's logo on the left, "Continue with …" centred, light and dark. Google's button is ours
too (Google's token client opens its window on our click), never the one Google draws, so the
two always match. The 40px height is the one exception to `min-h-11`, set by those guidelines.
Brand logos (`TelegramLogo`, `GoogleLogo`, `YouTubeLogo`) are the one exception to "icons come from lucide".
A new provider gets the same `.provider-btn`, never a coloured button of its own.

## First steps (`FirstSteps`)

A banner as wide as the page, on the soft primary fill, with a count badge of the steps still to do (owner, 2026-12-25:
more visible than one quiet button). It opens the list in a sheet; the list never stands on the page itself.
The steps are what we do not know yet, not a tour (owner, 2026-12-25): the skipped setup, how to study (only for whom
`path` is open), the reminders with the time zone (`NotificationSheet`, for a learner with Telegram), a set of words, the
monster. How to study is one step that runs from the choice to the plan: studying freely ticks it at once, the Ascent
with the level found. Without the Path only "Grammar" offers the level test (below) and the menu has Progress, where the way back to the Path stands; the plan itself has
"Study another way" under its goal and pace, which opens the same choice again.

Every step opens over the page the learner is on, in a sheet (`FirstStepSheet`), so closing it brings them back (owner,
2026-12-25); none leads to another page. The sheet shows the step's own page with `in-sheet`, which leaves out what the sheet
has already: the title, the way back. A step half done is not lost with the sheet: the level test goes on from the same question.
Saving the monster closes the sheet; every step is ticked the moment it is done.

## The Ascent (`PathView`)

One question a screen, and what is known already is not asked again: how to study (`PathChoice`), where are you now
(`PathStart`: the test, or "just starting"), the level found with the goal and the pace (`PathResult`), what to talk
about (`PathTopics`), the plan (`PathPlan`). A short route asks less: how to study, where are you now, for how many days
(`PathShort`), the plan. Every one of them is a `ClimbCard`: the same picture of the ridge (`ClimbPicture`, `lib/climb.ts`), then the
question or the day, then one floating button.

- **A short route is a stretch of the Ascent with an end in sight** (`PathShort`, core `short-plan.ts`; owner, 2026-12-26):
  7, 14 or 30 days over the same steps, words, games and scenes, so nothing done on it is lost. Each length says which parts
  of the level it reaches and the first day by name: something for a beginner to hold on to. The day's words are those of its step
  (`{ skill }` in the word picker), offered alone. It counts days of study, never days in a row: no streak, no flame,
  nothing to lose. Its picture is a near hill (`ShortPicture`, `lib/short-route.ts`): a stone a day, a hut on top. The heading says "Day 3 of 7";
  goal and arrival date are not asked. At its end (`PathShortOver`) stand the steps practised by name, and one button to the Ascent.
- **The level is found, not guessed** (owner, 2026-12-26: "questions by the level, not too easy and not too hard; test grammar and words").
  The result says in words whether words or grammar are ahead (core `placementLean`), never a figure. "Grammar" (`RulesView`) offers the
  test beside the next topic while the level is unknown, picks the topic nearest to the level (`nextLesson`), one level lower when the
  words are ahead, and says so when only harder topics are written. In a scene the partner goes one step towards how the learner writes.
- **A scene may be a riddle** (core `map/game.ts`; owner, 2026-12-26: "more games like that, for the Ascent"). The other person knows
  something the learner does not; the learner finds it out by asking and acts on it on a board above the answer box (`SceneBoard`): hands
  over a backpack, walks to a house, looks for the keys, pays at the stall, picks an evening. Describing what stands on the screen
  was no game but a translation. Core judges the act, not the model; another secret is dealt each time. What a picture means has to be
  seen from the picture: an icon beside the backpack went unread. Small talk and family stay plain talk. Audit: `PATH_A1=1 PAGES=pathGames`.
- **Everyone has the short route, testers alone the Ascent** (owner, 2026-12-26): without it the page, the menu, the bar and the tab say
  "Short route" (`pathTitle`), the Ascent is named nowhere, and the main button at the end is another route. Until such a learner sets out,
  the menu says Progress and no bar stands over the site. A new text about the plan is read as both of them would: `ACCESS='{"path":"off"}'` in the audit.
- **The picture says where the learner is:** marks for the levels, the flag on the goal, a light between two marks that
  climbs with every step ticked and passes a mark only by the test. With the day done a tent is lit. Its
  colours are those of the other pictures (`styles/picture.css`); all it says stands in words beside it.
  The sky and the slopes are the learner's own (owner, 2026-12-26; `lib/sky.ts`): the sun by day, low at dawn and dusk, the
  moon at night; snow in winter, green in spring and summer, ochre in autumn, turned round south of the equator. The slope
  under the names of the levels stays dark in all of them. The hill of a short route has the same sky (`ClimbSky`). See each with `NOW=` in the audit.
- **One set of words:** the Ascent is the whole, the *level* where the learner is, the *goal* the level they choose, a
  *step* one "I can", the *plan* what to do today. No "programme", "training" or "path" on the screen.
- **The page is very simple** (owner, 2026-12-26: "clear, with no needless texts and elements"): the day with its one button,
  then one card of at most five short rows, all shut: the summary when there is one, the steps, climbing together,
  the history, the plan's settings (level, goal and pace; topics; reminders). Only a friend waiting for an answer
  opens a row by itself. Something new goes inside a row, never into a card of its own; `staysSimple` in the audit counts.
  The figures and the achievements are on `/progress/` (`ProgressView`), one tap from the history.
- **The level is the learner's to say** (`PathLevel`; owner, 2026-12-26: "I skipped the test and stand at A1, but I want C1"). Level, test,
  goal and pace are one row of the settings; a link among the steps, where one looks for it, opens that row at the level.
- **Today comes first.** The day has at most three parts (`dayParts`): repeating, new words (saving them, then learning them),
  the scene of the current step (`PathScene`). Only the one to do now has a figure: how many words are left. The button says
  what it does ("Review words", `TASK_ACTION`), never "Start" or "Continue" (owner, 2026-12-26: under "10 of 20" it was not
  clear what to do). So there is no list of modes.
  Each part still to do is a link as well, in any order; a part done is only text (owner, 2026-12-26).
  One explicit action, no noise (owner, 2026-12-26): no arrows and no joining lines among the parts, no lines between the rows
  below, and nothing else to press beside the button. The words can be played from Games; every answer there counts for the day.
  A finished day offers one thing more, drawn at random from what the learner may open (`lib/random-activity.ts`).
  A part done stays done: words that come due after the day's first answer wait for tomorrow (`countForDay`).
- **One button leads through the day** (owner, 2026-12-26: "after a round it is not clear what to do next"). A stage has no
  rounds: it deals cards until the plan has its words, only the words the plan counts (`/review/next?learnt=1`,
  `?unlearnt=1`, always with the plan's `lang`), then says "Done", what comes next, and has "Next"; no figures of how it went. After the last stage come
  those skipped, then the plan. Half-way, the way on in `PathBar` is called "Skip", never "Next". At the end of a stage the
  page has the button and the bar steps aside (`nextOnPage`).
  Every stage has its one button in the same place: among the new words it saves them, gets more while the plan wants more,
  then leads on. A task that is done is ticked and struck through (owner, 2026-12-26).
  The bar is one line in every language, no taller than its button (owner, 2026-12-26: a bubble of three lines was too fat):
  the short name of the part, the count, the way on. Where it stands in the page and floats over nothing it has no fill.
- **The history is a diary, not a report** (owner, 2026-12-26: "the results of everything done"): a card a day, a folded row for
  each thing done, its result inside, a scene with its whole talk (`SceneTalk`). A past day can be gone through again (owner: "restore the lesson,
  a snapshot of it"): its words as cards, its scene from the start. No totals and no charts. A row with nothing inside has no chevron (`PathHistoryRow`).
- **A day is of one language** (owner, 2026-12-26: "it offers me saved words in another language than the one I chose").
  Its cards, its games and its counts take the words of the plan's language alone: saved in it, or saved in the learner's
  own language with a translation into it. Review opened from the menu still deals every language.
- **Another time a day plans the day anew** (owner, 2026-12-26), at the tap: the tasks for every pace come with the plan
  (`arrivals`), and the new day stands right under the choice (`PathPace`). What was done today counts in it.
- **A word to oneself is behind the picture** (`PathNote`; owner, 2026-12-26: "but not so much that they avoid the app"). A tap on
  the climb opens what the learner wrote to themselves, or an empty field. Offered in words once, with the level just found.
  It is never shown unasked, never in a reminder, never counted, and no model reads it.
- **Left half-way, it goes on from there.** The device remembers for the day the stage and the scene (`lib/path-place.ts`),
  the cards shown and the words picked (`lib/kept-today.ts`); "Continue" in the bar and on the plan leads back to them.
  On another device the day goes on from its first open stage.
- **A mark in a list is not a button** (owner, 2026-12-26: "one wants to press the circles"). A line that only tells has a `ListMark`:
  a green tick when done, before that a grey picture of its own (`lib/path-icons.ts`; the owner found a plain dot dull), in gold on the
  one to do now (owner, 2026-12-26: "it should be clear by colour that a level is passed: green and yellow"). A stage of the plan is coloured the
  same way: green with a tick when all its steps are done, gold while under way, and a screen reader hears "done". A new step gets its picture there; a test asks for it. Where the lines come in turn the
  class `trail` joins them, as on the picture. Rings, filled circles and tonal plates are for what can be pressed.
- **Friends climb together** (core `climb-together`, `PathTogether`; owner, 2026-12-26). Their faces stand on the ridge where
  they are (`climbersOn` keeps them apart), and the row under the plan says the same in words. Nobody is shown before both
  have said yes, and what each will see is written beside the yes (`web.climb.sees`), on the plan, on Friends and on the
  page of a link. A no is not told to the other. The friends are read together with the plan, or their row would push the others down.
- **The reminders are set here too** (owner, 2026-12-26): a folded row with `NotificationForm study`, the times, the time zone
  and the channel. It is the one schedule of Settings, not a second; which words come at the other times is left to Settings.
- **The week and the month are summed up in words** (core `learning-path/advice.ts`, `PathSummary`; owner, 2026-12-26). Once
  each in their own time at most the model says what was done and what comes next; with both there they stand in one row, the week first. The
  week also corrects the plan: up to three steps first, and another pace on a button. No figure, no mark, no message while
  it is thinking or when it fails. Nothing is said early: the first words wait for seven days of study by the plan (study
  before it does not count), a week needs four days of study in it, a month twelve. A skill practised is told as
  practised, never as mastered: no "confidently", "fast", "already can". The week's words leave the page after two weeks.
- **The learner's topics run through all of it** (`lib/path-topics.ts`, core `learning-topics`): up to five, from the list or
  in their own words. One is the topic of the day; the new words of the day begin with it. New words, phrases, the mentor, a talk and
  the games on the dictionary (snake, feed, explain) follow them. Games and lessons written beforehand do not, and no
  screen says they do. Studying freely, the learner is not followed by them; they are kept for the way back.

## Install guide (`InstallGuide`)

How to add the app to the home screen or desktop is one walk-through in a `BottomSheet`, with steps for this
browser on this device (`lib/install-guide.ts`): Safari, Chrome, Edge, Firefox and others on iPhone/iPad (Safari
only before iOS 16.4), Safari on a Mac, Chrome, Samsung, Firefox, Edge, Opera, Yandex and phone makers' browsers on
Android, Chrome, Edge and the rest on a computer, and in-app browsers like Telegram's, which are sent to a real
browser first. A browser with its own install window gets that window instead.

It is offered on the Translate page by `InstallBanner`, one pill as wide as its words: the app's icon, "Install
the app" and a cross. Never during onboarding, in an account's first three days, or on a visit that still had "First steps"
open: the learner first finds out what the site is for. "Not now" waits a week, "Don't show again",
finishing or installing stop it; passed by on three days, it rests for a week (One banner at a time). Settings → Install the app opens the guide any time.
Where the app is known to be installed, both the banner and the Settings row are gone: inside the app itself, and in Chrome
and Edge, which answer `getInstalledRelatedApps` (the manifest's `related_applications`; its `id` is production's address,
so on a computer the dev site does not recognise itself). Safari never tells, so there the banner stops only once answered.

## Waiting for an answer in a conversation

While the tutor or the mentor is thinking, `ThinkingPulse` stands where the answer will appear: two soft
shapes, no bubble, no monster, no visible words (the owner's choice, 2026-12-23). It shows as soon as the
wait begins, and in a live call its place is always kept, so coming and going never moves the text.

## Liking what is offered (`LikeButton`, `RecommendedMark`)

There is a like and no dislike, and no counts (owner, 2026-12-25). One learner's like, or a channel one of them added,
is enough: it gets a star and stands first for everyone, all of them shown. The like is a line icon without a fill,
muted, never coloured; a given one is lightly filled in and pressed again is taken back. Shown at once
(`lib/suggestion-likes.ts`).
A video's title in a foreign language has "Translate the title" under it (`TitleTranslation`, inside `VideoCard`).

## A page of several long lists

Lists that would push each other out of reach (Videos: mine, trending, creators) are shown one at a time, chosen by a row
of `ToggleChip`s under the page's main field (owner, 2026-12-25: no long scroll to the next one).

## A job that takes a minute

Extracting phrases opens the video's own page at once (owner, 2026-12-25), never a thin notice above the list:
`ExtractingPhrases` shows the monster searching and a bar, above the video so that a phone's quick buttons do not cover
it, and `PhraseSkeletons` hold the places of the phrases. The bar is an estimate (`expectedProgress`): it stops short of the end and says no number.

## Loading inside a card

A paragraph that is still loading inside a card shows `MonsterLoader inline` (a small monster
beside text-shaped lines), never a bare "Working…". The monster is always in colour: the learner's own, or the app's
blue one (the owner turned down the grey silhouette, 2026-12-24).
The translate card is one card from the moment a word is sent to the last part of the answer: every block and
button holds its place from the first frame (Save, sound and the word's menu shown but not pressable until the card
is final), placeholders are soft bars the size of what replaces them, and arriving text types itself out via
`StreamText`. While it waits, `MonsterThinking` stands in the emoji's place beside the word (`size="sm"`), doing one
`mood` per wait — running, searching, riding a bike or skating — and the wait phrase sits in the translation's
placeholder row. A block that can only arrive late above other content glides in (`collapse`), and carries its gap
inside the folding child: margins and padding outside it snap. `pnpm --filter @polyglot/web visual` replays the
answer as web-api streams it and fails when text on the card jumps.

## Visual audit (`apps/web/scripts/visual-audit/`)

Run it after any visual change: `pnpm --filter @polyglot/web visual` builds the site and shoots every
page at 390/820/1180/1440, light and dark, with short words, extreme ones and a phrasal verb whose card has every part filled in (`fixtures.mjs` mocks the
whole `/api`, no web-api or database needed). It prints what a screenshot hides: horizontal scroll,
layout shift on a first and a repeat visit, font sizes off the scale, other fonts, and the translate box
moving between modes. Any problem makes the run exit with an error. Screenshots land in `apps/web/.visual-audit/` (git-ignored); look at them too.
`VIEWS=all` adds every screen size above, `BROWSER=webkit` runs Safari's engine.
Narrow a run with `PAGES=review VIEWS=390x844 THEMES=dark LENS=phrasal UI=ru`; judge a change to the word card on
`phrasal` first, "put up with" as a learner would see it. `pnpm --filter
@polyglot/web visual:serve` serves the same mocked site at `http://localhost:4399` to click through by hand.
A page that starts calling a new endpoint needs its answer in `fixtures.mjs` (the run prints `MISSING`).
