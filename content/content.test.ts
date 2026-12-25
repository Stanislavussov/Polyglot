/** Every lesson in `content/`: what a program can say against it keeps it from being merged. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type BlindCheck,
  blindIssues,
  contentHash,
  grammarTextsSchema,
  grammarTopicSchema,
  textIssues,
  topicIssues,
} from "@polyglot/core";
import { describe, expect, it } from "vitest";

const ROOT = import.meta.dirname;
const read = (...path: string[]): unknown => JSON.parse(readFileSync(join(ROOT, ...path), "utf8"));
const lock = read("published.lock.json") as Record<string, string>;
const files = readdirSync(ROOT, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .flatMap(({ name: lang }) => readdirSync(join(ROOT, lang, "topics")).map((file) => [lang, file] as const));
const topics = files.filter(([, file]) => file.split(".").length === 3);

describe.each(topics)("%s %s", (lang, file) => {
  const topic = grammarTopicSchema.parse(read(lang, "topics", file));
  const name = file.replace(/\.json$/, "");

  it("is named by its id and can be taught", () => {
    expect(topic.id).toBe(`${lang}.${name}`);
    expect(topicIssues(topic)).toEqual([]);
  });

  it("has whole texts in every language it is written in", () => {
    const texts = files.filter(([of, other]) => of === lang && other.startsWith(`${name}.`) && other !== file);
    expect(texts.map(([, other]) => other.split(".")[2])).toEqual(expect.arrayContaining(["en", "ru"]));
    for (const [, other] of texts) expect(textIssues(topic, grammarTextsSchema.parse(read(lang, "topics", other)))).toEqual([]);
  });

  it("was solved blind as it is now, once published", () => {
    if (lock[topic.id] !== contentHash(topic)) return;
    expect(existsSync(join(ROOT, lang, "checks", file))).toBe(true);
    expect(blindIssues(topic, read(lang, "checks", file) as Record<string, BlindCheck>)).toEqual([]);
  });
});
