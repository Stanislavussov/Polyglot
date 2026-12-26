# Browser extension

Select a word on any page → right-click → **Translate with Polyglot** (or `Alt+Shift+P`) → a small
card with a short translation and **Save**. The toolbar button opens a window with a text field.

On our own website the extension steps aside: the site helps with words by itself, and the shortcut or the menu only opens that help.

## Build

```bash
pnpm --filter @polyglot/extension build
```

| Folder | For |
|---|---|
| `dist/chrome` | Chrome, Edge, Brave, Opera, Vivaldi, Yandex Browser |
| `dist/firefox` | Firefox, desktop and Android |
| `dist/safari` | input for the Safari converter |

For a local website: `EXTENSION_SITE=http://localhost:4322 pnpm --filter @polyglot/extension build`.

## Try it

- **Chrome:** `chrome://extensions` → Developer mode → Load unpacked → `dist/chrome`.
- **Firefox:** `about:debugging` → This Firefox → Load Temporary Add-on → `dist/firefox/manifest.json`.
- **Safari:** `xcrun safari-web-extension-converter dist/safari`, then run the Xcode project.

## Publish

Raise `version` in `package.json`, build without `EXTENSION_SITE`, upload each folder as a zip to its
store. The website with `/extension/` and `/api/ext/` must be live first.
