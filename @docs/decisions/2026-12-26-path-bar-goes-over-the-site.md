# The Path's bar goes with the learner over the whole site

**Decision:** Start on the plan sets the day going (`learning_paths.started_on`). From then on `PathBar` stands at the foot
of every page, right above the dock on a phone: on a stage it counts what is done and leads to the next one, on any other
page it leads back to the stage still to do. It goes when the day is done or when the learner puts it away.
This replaces the bar above the title of `2026-12-25-path-leads-from-page-to-page.md`; the addresses of the stages stay.

- **What is where:** the address holds only which stage a page was opened as. What is done and that the day is under way
  is on the server, so a day begun on one device goes on and ends on another. The browser keeps a copy for the first
  frame only.
- **Nothing floats over anything else:** the bar measures itself into `--dock-h`; whatever floats or sticks at the foot of
  a page stands on top of that. The visual audit fails on any two that overlap (`watchClashes`).
- **"Save new words" counts words added to the dictionary,** by the time they were added. It counted "save" events of the
  effort journal before, and those are not written for words from sets, videos and articles: three saved showed as one.

**Why:** The owner (2026-12-26): going by the Path it is easy to get lost; a floating button must lead over the site itself,
the state must work from different devices, and above all the bar must not overlap other floating buttons.

**Rejected:** The state in the address or in local storage: neither reaches the other device. Keeping `?path=` on every link:
one link without it loses the bar.

**Not done:** Active days and Progress still leave out words saved from sets, videos and articles.

**Breaks if:** Something new floats at the foot of a page without `--dock-h`.
