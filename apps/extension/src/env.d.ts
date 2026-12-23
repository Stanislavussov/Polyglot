/** Set by scripts/build.ts. */
declare const __SITE__: string;
declare const __BROWSER__: "chrome" | "firefox" | "safari";

declare module "*.css" {
  const text: string;
  export default text;
}
