# Task 96 — Audit every screen of the web app on every device

**Status:** to do · **Date:** 2026-12-23

## Goal

The rule "Every screen and platform" (`@docs/agents/web-design.md`) came after most screens were built. Until now the
audit covered four sizes in Chrome's engine only. Check what already ships against the rule and fix what fails.

## Steps

1. Run the audit for all pages with `VIEWS=all`, in Chromium and with `BROWSER=webkit`, light and dark, with short and
   long text, in English and in the longest languages (`UI=de`, `UI=uk`, `UI=kk`). Run it in parts (`PAGES=`).
2. Look at the tablet shots of every page, both ways up: is the room used, is anything phone-sized in an empty screen?
3. Play what a plain page load does not show, and give each its walk in the script: "Feed the monster", "Word snake",
   review, sheets and dialogs, the open keyboard.
4. On real devices: one iPhone, one iPad, one Android phone, each in the browser and as the installed app. Sound,
   keyboard, notch, turning the device in the middle of a task.
5. Write the findings here as a table (screen, device, what is wrong, how bad), then fix them worst first.

## Done when

- The audit reports no problems for any page in both engines at every size.
- Steps 3 and 4 are done and their findings are fixed or written down with a reason.

## Findings

Kids mode was checked in both engines at every size on 2026-12-23, not yet on a real device. Nothing else was.
