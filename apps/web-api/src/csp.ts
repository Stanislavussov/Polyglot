// Telegram's sign-in widget is the only third-party script. Google needs nothing here: its sign-in is a plain
// visit to Google's page and back.
export function contentSecurityPolicy(scriptHashes: string[]): string {
  return [
    "default-src 'self'",
    // 'wasm-unsafe-eval' lets the text reader of "words from a photo" (public/ocr) compile its WebAssembly;
    // unlike 'unsafe-eval' it opens nothing for JavaScript.
    ["script-src 'self' 'wasm-unsafe-eval' https://telegram.org", ...scriptHashes].join(" "),
    "frame-src https://oauth.telegram.org",
    // YouTube's two image hosts: a video's preview and its channel's picture.
    "img-src 'self' data: https://t.me https://*.telegram.org https://i.ytimg.com https://yt3.ggpht.com https://yt3.googleusercontent.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    // Telegram's widget fetches the login from oauth.telegram.org once its popup closes. A first-time
    // sign-in always lands there, so leaving the host out made the first attempt end with no user.
    // The service worker re-fetches the font files to keep them for offline use.
    "connect-src 'self' https://oauth.telegram.org https://fonts.googleapis.com https://fonts.gstatic.com",
    // Pronunciation arrives as fetched bytes played from a blob: URL.
    "media-src 'self' blob:",
    "frame-ancestors 'none'",
  ].join("; ");
}
