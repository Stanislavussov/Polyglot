// Writes the emoji picker's data into src/emoji: every emoji by group, and its name and search words in each
// interface language. Run by hand when a newer emoji version is wanted, and commit the result: the sources
// (Unicode's CLDR) take 160 MB, too much to install for every build.
//   pnpm --filter @polyglot/web emoji
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// An emoji newer than the viewer's phone is an empty box, and a friend sees the icon on their own phone:
// 15.1 is in iOS 17.4 (2024) and Android 15.
const NEWEST_EMOJI = 15.1;
const GROUP_KEYS: Record<string, string> = {
  smileys_emotion: "faces",
  people_body: "people",
  animals_nature: "animals",
  food_drink: "food",
  travel_places: "travel",
  activities: "activities",
  objects: "objects",
  symbols: "symbols",
  flags: "flags",
};
const LOCALES_DIR = fileURLToPath(new URL("../../../packages/core/src/modules/i18n/locales", import.meta.url));
const OUT_DIR = fileURLToPath(new URL("../src/emoji", import.meta.url));

type Annotations = Record<string, { default?: string[]; tts?: string[] }>;
type Group = { slug: string; emojis: { emoji: string; emoji_version: string }[] };

const downloads = mkdtempSync(join(tmpdir(), "emoji-"));

function unpack(name: string, version: string): string {
  const archive = execFileSync("npm", ["pack", `${name}@${version}`, "--silent"], { cwd: downloads, encoding: "utf8" });
  const dir = mkdtempSync(join(downloads, "package-"));
  execFileSync("tar", ["xzf", join(downloads, archive.trim()), "-C", dir]);
  return join(dir, "package");
}

const readJson = <T>(...path: string[]): T => JSON.parse(readFileSync(join(...path), "utf8")) as T;
const writeJson = (file: string, data: unknown) =>
  writeFileSync(join(OUT_DIR, file), `${JSON.stringify(data, null, 2)}\n`);

/** "немецкий" finds the German flag: in an app about languages a flag is looked up by its language. */
function flagLanguage(emoji: string, lang: string): string[] {
  const letters = [...emoji].map((char) => (char.codePointAt(0) ?? 0) - 0x1f1e6);
  if (letters.length !== 2 || letters.some((letter) => letter < 0 || letter > 25)) return [];
  const region = String.fromCharCode(...letters.map((letter) => letter + 65));
  const { language } = new Intl.Locale(`und-${region}`).maximize();
  const name = new Intl.DisplayNames(lang, { type: "language", fallback: "none" }).of(language);
  return name ? [name] : [];
}

try {
  const groups = readJson<Group[]>(unpack("unicode-emoji-json", "0.9.0"), "data-by-group.json").map((group) => {
    const key = GROUP_KEYS[group.slug];
    if (!key) throw new Error(`Unknown emoji group: ${group.slug}`);
    return { key, emoji: group.emojis.filter((e) => Number(e.emoji_version) <= NEWEST_EMOJI).map((e) => e.emoji) };
  });
  writeJson("emoji-catalogue.json", Object.fromEntries(groups.map(({ key, emoji }) => [key, emoji.join(" ")])));

  const simple = unpack("cldr-annotations-full", "49.1.0");
  const derived = unpack("cldr-annotations-derived-full", "49.1.0");
  for (const file of readdirSync(LOCALES_DIR).filter((name) => name.endsWith(".json"))) {
    const lang = file.replace(".json", "");
    const annotations: Annotations = {
      ...readJson<{ annotationsDerived: { annotations: Annotations } }>(
        derived,
        "annotationsDerived",
        lang,
        "annotations.json",
      ).annotationsDerived.annotations,
      ...readJson<{ annotations: { annotations: Annotations } }>(simple, "annotations", lang, "annotations.json")
        .annotations.annotations,
    };
    const words = groups.flatMap(({ emoji }) =>
      emoji.map((one) => {
        // CLDR writes its keys without the "show as a picture" mark.
        const found = annotations[one.replaceAll("\uFE0F", "")];
        const name = found?.tts?.[0];
        if (!name) throw new Error(`${lang} has no name for ${one}`);
        const others = [...(found.default ?? []), ...flagLanguage(one, lang)].filter((word) => word !== name);
        return [one, [name, ...new Set(others)]];
      }),
    );
    writeJson(
      `emoji-words.${lang}.json`,
      Object.fromEntries(words.map(([one, all]) => [one, (all as string[]).join("|")])),
    );
  }
} finally {
  rmSync(downloads, { recursive: true, force: true });
}
