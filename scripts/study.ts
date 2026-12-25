/**
 * From the files of `content/` to a migration (Task 102, 04, section 5). Calls no model: lessons are written by hand and
 * solved blind by separate agents that see only what `blind` prints.
 *
 *   pnpm study status             what is written, solved and published
 *   pnpm study lint               everything the code can say against a topic
 *   pnpm study blind <dir>        the exercises without answers, for two solvers; put <dir> outside the repository
 *   pnpm study judge <dir>        solver-1.json and solver-2.json from <dir> into content/<lang>/checks/
 *   pnpm study migration <file>   fills an empty migration made by `drizzle-kit generate --custom`
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import {
  type BlindCheck,
  blindIssues,
  contentHash,
  type Exercise,
  exerciseHash,
  type GrammarTexts,
  type GrammarTopic,
  grammarTextsSchema,
  grammarTopicSchema,
  mixed,
  STUDY_FORMAT,
  textIssues,
  topicIssues,
} from "@polyglot/core";

const ROOT = join(import.meta.dirname, "..", "content");
const LOCK = join(ROOT, "published.lock.json");
/** A topic leaves only with these; the other interface languages fall back to English. */
const NEEDED_TEXTS = ["en", "ru"];

interface Written {
  topic: GrammarTopic;
  texts: Record<string, GrammarTexts>;
  checks: Record<string, BlindCheck>;
  checksFile: string;
}
type Lock = Record<string, string>;

const readJson = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));
const writeJson = (file: string, value: unknown) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
const exercisesOf = (topic: GrammarTopic): Exercise[] => [
  ...topic.lessons.flatMap(({ exercises }) => exercises),
  ...topic.reserve,
];

function readAll(): Written[] {
  return readdirSync(ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap(({ name: lang }) => {
      const dir = join(ROOT, lang, "topics");
      const files = readdirSync(dir);
      // `verb.past-perfect.json` is a topic, `verb.past-perfect.ru.json` its texts.
      return files
        .filter((file) => file.split(".").length === 3)
        .map((file): Written => {
          const name = basename(file, ".json");
          const texts = files.filter((other) => other.startsWith(`${name}.`) && other.split(".").length === 4);
          const checksFile = join(ROOT, lang, "checks", file);
          return {
            topic: grammarTopicSchema.parse(readJson(join(dir, file))),
            texts: Object.fromEntries(
              texts.map((other) => [other.split(".")[2], grammarTextsSchema.parse(readJson(join(dir, other)))]),
            ),
            checks: existsSync(checksFile) ? (readJson(checksFile) as Record<string, BlindCheck>) : {},
            checksFile,
          };
        });
    });
}

function issuesOf({ topic, texts, checks }: Written): string[] {
  return [
    ...topicIssues(topic),
    ...NEEDED_TEXTS.filter((lang) => !texts[lang]).map((lang) => `no ${lang} texts`),
    ...Object.entries(texts).flatMap(([lang, text]) => textIssues(topic, text).map((issue) => `${lang}: ${issue}`)),
    ...blindIssues(topic, checks),
  ];
}

const readLock = (): Lock => (existsSync(LOCK) ? (readJson(LOCK) as Lock) : {});

/** What the solver sees: no answer, no source, no reason, and the options in another order. */
function question(topicId: string, exercise: Exercise) {
  const id = `${topicId}#${exercise.id}`;
  switch (exercise.kind) {
    case "choose":
      return { id, task: "choose one option", prompt: exercise.prompt, options: mixed([exercise.answer, ...exercise.wrong], id) };
    case "form":
      return { id, task: "fill the gap with the word in the right form", prompt: exercise.prompt, word: exercise.base };
    case "order":
      return { id, task: "build one sentence from all the tiles", tiles: mixed(exercise.tiles, id) };
    case "sort":
      return { id, task: "sort into group 0 or 1; answer with a digit an item", groups: exercise.groups, items: exercise.items.map(({ text }) => text) };
    case "fix":
      return { id, task: "rewrite only the part in brackets", prompt: exercise.prompt };
    case "join":
      return { id, task: "say it in one sentence", from: exercise.from, use: exercise.use, start: exercise.start };
  }
}

function blind(all: Written[], dir: string): void {
  mkdirSync(dir, { recursive: true });
  const open = all.flatMap(({ topic, texts, checks }) => {
    const left = exercisesOf(topic).filter((item) => checks[item.id]?.hash !== exerciseHash(item));
    return left.length === 0 ? [] : [{ hint: texts.en?.choice, labels: texts.en?.labels, questions: left.map((item) => question(topic.id, item)) }];
  });
  writeJson(join(dir, "questions.json"), open);
  console.log(`${open.flatMap(({ questions }) => questions).length} questions in ${dir}/questions.json`);
}

/** `possible`: other options the solver would also accept, for `choose`. */
type Solved = Record<string, { answer: string; possible?: string[] }>;

function judge(all: Written[], dir: string): void {
  const [first, second] = ["solver-1.json", "solver-2.json"].map((file) => readJson(join(dir, file)) as Solved);
  if (!first || !second) throw new Error("Two solvers are needed");
  // An exercise changed since then was not solved: an answer counts only for the question as the solvers saw it.
  const asked = new Set((readJson(join(dir, "questions.json")) as { questions: unknown[] }[]).flatMap(({ questions }) => questions.map(contentHash)));
  for (const { topic, checks, checksFile } of all) {
    const next: Record<string, BlindCheck> = {};
    for (const exercise of exercisesOf(topic)) {
      const id = `${topic.id}#${exercise.id}`;
      const [one, two] = [first[id], second[id]];
      const old = checks[exercise.id];
      if (one && two && asked.has(contentHash(question(topic.id, exercise)))) {
        next[exercise.id] = {
          hash: exerciseHash(exercise),
          answers: [one.answer, two.answer],
          wrongOptionsImpossible: !one.possible?.length && !two.possible?.length,
        };
      } else if (old) next[exercise.id] = old;
    }
    mkdirSync(join(checksFile, ".."), { recursive: true });
    writeJson(checksFile, next);
  }
}

const quoted = (value: unknown): string => `'${(typeof value === "string" ? value : JSON.stringify(value)).replaceAll("'", "''")}'`;

function migration(all: Written[], file: string): void {
  if (readFileSync(file, "utf8").includes("INSERT")) throw new Error(`${file} is not empty: a published migration never changes`);
  const lock = readLock();
  const statements: string[] = [];
  for (const written of all) {
    const { topic, texts } = written;
    const issues = issuesOf(written);
    if (issues.length > 0) {
      console.log(`${topic.id} stays: ${issues.length} to mend`);
      continue;
    }
    const hash = contentHash(topic);
    if (lock[topic.id] !== hash) {
      statements.push(
        `INSERT INTO "study_items" ("id", "lang", "format", "hash", "body") VALUES (${quoted(topic.id)}, ${quoted(topic.lang)}, ${STUDY_FORMAT}, ${quoted(hash)}, ${quoted(topic)}::jsonb)\n` +
          'ON CONFLICT ("id") DO UPDATE SET "format" = excluded."format", "hash" = excluded."hash", "body" = excluded."body", "retired_at" = NULL;',
      );
      lock[topic.id] = hash;
    }
    for (const [lang, text] of Object.entries(texts)) {
      const key = `${topic.id}.${lang}`;
      const textHash = contentHash(text);
      if (lock[key] === textHash) continue;
      statements.push(
        `INSERT INTO "study_texts" ("item_id", "ui_lang", "body") VALUES (${quoted(topic.id)}, ${quoted(lang)}, ${quoted(text)}::jsonb)\n` +
          'ON CONFLICT ("item_id", "ui_lang") DO UPDATE SET "body" = excluded."body";',
      );
      lock[key] = textHash;
    }
  }
  if (statements.length === 0) throw new Error("Nothing new to publish");
  writeFileSync(file, `-- Written by \`pnpm study migration\` from content/. To correct a lesson, change its file and make a new one.\n${statements.join("\n--> statement-breakpoint\n")}\n`);
  writeJson(LOCK, Object.fromEntries(Object.entries(lock).sort(([a], [b]) => a.localeCompare(b))));
  console.log(`${statements.length} rows in ${file}`);
}

const [command, target] = process.argv.slice(2);
const all = readAll();
if (command === "status") {
  const lock = readLock();
  for (const written of all) {
    const published = lock[written.topic.id] === contentHash(written.topic) ? "published" : "not published";
    console.log(`${written.topic.id}: ${exercisesOf(written.topic).length} exercises, ${issuesOf(written).length} to mend, ${published}`);
  }
} else if (command === "lint") {
  const issues = all.flatMap((written) => issuesOf(written).map((issue) => `${written.topic.id}: ${issue}`));
  console.log(issues.join("\n") || "Nothing to mend");
  process.exitCode = issues.length > 0 ? 1 : 0;
} else if (command === "blind" && target) blind(all, target);
else if (command === "judge" && target) judge(all, target);
else if (command === "migration" && target) migration(all, target);
else throw new Error("Usage: pnpm study status | lint | blind <dir> | judge <dir> | migration <file>");
