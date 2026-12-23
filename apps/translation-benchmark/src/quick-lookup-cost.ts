/**
 * Task 94: what one quick lookup costs and how long it takes, against the full card for the same
 * word, on the same model. Real AI calls, no database. Answers are printed for a human to judge.
 */
import { type AIRequestLog, generateObject, setAIRequestMetricSink } from "@polyglot/adapter-ai";
import {
  DEFAULT_QUICK_LOOKUP_CONFIG,
  FULL_OUTPUT,
  initLanguageRegistry,
  type QuickLookupDeps,
  runQuickLookup,
  translate,
} from "@polyglot/core";

const WORDS: { text: string; lang: string }[] = [
  { text: "Fenster", lang: "de" },
  { text: "Feierabend", lang: "de" },
  { text: "zastávka", lang: "cs" },
  { text: "samozřejmě", lang: "cs" },
  { text: "stunning", lang: "en" },
  { text: "bank", lang: "en" },
  { text: "give up", lang: "en" },
  { text: "went", lang: "en" },
  { text: "desarrollo", lang: "es" },
  { text: "окно", lang: "ru" },
  { text: "договориться", lang: "ru" },
  { text: "qwrtzp", lang: "en" },
];
const NATIVE = "ru";
// The app loads these from its database; without them every page-language hint is dropped in silence.
initLanguageRegistry(
  Object.entries({ en: "English", de: "German", cs: "Czech", ru: "Russian", es: "Spanish" }).map(([code, name]) => ({
    code,
    name,
    isSupported: true,
  })),
);
const LEARNING = ["en", "de", "cs"];
const PARALLEL = 4;

interface Sample {
  ms: number;
  costUsd: number;
  outputTokens: number;
}

const requests: AIRequestLog[] = [];

const deps: QuickLookupDeps = {
  settings: { getQuickLookupConfig: async () => DEFAULT_QUICK_LOOKUP_CONFIG } as QuickLookupDeps["settings"],
  translationRequests: {
    countRequestsInWindow: async () => 0,
    logTranslationRequest: async () => undefined,
  } as unknown as QuickLookupDeps["translationRequests"],
  users: {
    getSettings: async () => ({ nativeLang: NATIVE, learningLangs: LEARNING }),
  } as unknown as QuickLookupDeps["users"],
  vocabulary: { findByOriginalAndSource: async () => null },
  languageCache: { getLang: () => undefined, getAllLangs: () => [] } as unknown as QuickLookupDeps["languageCache"],
  quickTranslations: { find: async () => [], save: async () => undefined },
  ai: { generateObject },
  logEvent: () => undefined,
};

async function lookUp(text: string, pageLang: string): Promise<string> {
  const user = { id: 0, audienceGroup: "product", subscriptionPlan: "pro" } as const;
  const outcome = await runQuickLookup({ user, text, pageLang }, deps);
  if (outcome.status !== "done") return outcome.status;
  return outcome.translations
    .map(({ lang, text: word, synonyms }) => `${lang}: ${[word, ...synonyms].join(" / ")}`)
    .join("; ");
}

async function fullCard(text: string, lang: string): Promise<string> {
  const decision = await translate(
    {
      word: text,
      sourceLang: lang,
      targetLangs: lang === NATIVE ? LEARNING : [NATIVE],
      nativeLang: NATIVE,
      inputType: text.includes(" ") ? "phrase" : "word",
      outputConfig: FULL_OUTPUT,
      model: DEFAULT_QUICK_LOOKUP_CONFIG.modelId,
    },
    generateObject,
  );
  return decision.status;
}

async function measure(run: (text: string, lang: string) => Promise<string>): Promise<Sample> {
  requests.length = 0;
  const times: number[] = [];
  const queue = [...WORDS];
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let word = queue.shift(); word; word = queue.shift()) {
        const startedAt = Date.now();
        const answer = await run(word.text, word.lang).catch((error: unknown) => `FAILED ${String(error)}`);
        const ms = Date.now() - startedAt;
        times.push(ms);
        process.stdout.write(`  ${word.text} (${word.lang}) ${ms} ms → ${answer}\n`);
      }
    }),
  );
  const sum = (pick: (request: AIRequestLog) => number) =>
    requests.reduce((total, request) => total + pick(request), 0);
  return {
    ms: times.sort((a, b) => a - b)[Math.floor(times.length / 2)] ?? 0,
    costUsd: sum((request) => request.cost_usd) / WORDS.length,
    outputTokens: sum((request) => request.tokens.output) / WORDS.length,
  };
}

setAIRequestMetricSink((request) => {
  requests.push(request);
});
process.stdout.write(`${DEFAULT_QUICK_LOOKUP_CONFIG.modelId}\nquick\n`);
const quick = await measure(lookUp);
process.stdout.write("full\n");
const full = await measure(fullCard);
for (const [name, sample] of Object.entries({ quick, full })) {
  process.stdout.write(
    `${name}: median ${sample.ms} ms, $${(sample.costUsd * 1000).toFixed(3)} per 1000 words, ${sample.outputTokens.toFixed(0)} output tokens\n`,
  );
}
