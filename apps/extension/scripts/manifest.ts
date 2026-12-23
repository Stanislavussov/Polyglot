export type Browser = "chrome" | "firefox" | "safari";
export const BROWSERS: readonly Browser[] = ["chrome", "firefox", "safari"];

const ICONS = Object.fromEntries([16, 32, 48, 128].map((size) => [size, `icons/${size}.png`]));

/**
 * No permission to read sites: `activeTab` opens the one page where the learner asked for a word,
 * at the moment they ask. The only site named is ours, for the connect page.
 */
export function manifest(browser: Browser, version: string, site: string) {
  return {
    manifest_version: 3,
    name: "__MSG_extName__",
    short_name: "Polyglot",
    description: "__MSG_extDescription__",
    version,
    default_locale: "en",
    icons: ICONS,
    permissions: ["activeTab", "alarms", "contextMenus", "scripting", "storage"],
    // Firefox has no extension service workers; Safari prefers the same event page, and iOS refuses a persistent one.
    background:
      browser === "chrome"
        ? { service_worker: "background.js" }
        : { scripts: ["background.js"], ...(browser === "safari" && { persistent: false }) },
    action: { default_title: "__MSG_extName__", default_popup: "popup.html", default_icon: ICONS },
    commands: {
      "translate-selection": {
        suggested_key: { default: "Alt+Shift+P" },
        description: "__MSG_menuTranslate__",
      },
    },
    content_scripts: [{ matches: [`${matchOrigin(site)}/extension/*`], js: ["connect.js"] }],
    ...(browser === "firefox" && {
      browser_specific_settings: {
        gecko: {
          id: "extension@polyglot.monster",
          strict_min_version: "140.0",
          // The selected word goes to our server with the account's token; nothing else leaves the page.
          data_collection_permissions: { required: ["websiteContent", "authenticationInfo"] },
        },
        gecko_android: { strict_min_version: "142.0" },
      },
    }),
    ...(browser === "chrome" && { minimum_chrome_version: "110" }),
  };
}

/** Match patterns know no ports: `http://localhost:4322` has to be written without its own. */
function matchOrigin(site: string): string {
  const { protocol, hostname } = new URL(site);
  return `${protocol}//${hostname}`;
}
