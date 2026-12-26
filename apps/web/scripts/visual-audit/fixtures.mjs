/**
 * Canned /api answers for the visual audit (audit.mjs): every page renders without web-api or a database.
 * `long` swaps every word, name and sentence for an extreme one, to catch text that breaks a layout.
 * Keys are "METHOD /path" without the /api prefix; a page that calls something missing gets a 404 and the
 * audit prints MISSING, so add the answer here when a page grows a new request.
 */
import { findSkill, pathStages, shelfView, skillTextLang } from "@polyglot/core";
import { createFeedSession } from "@polyglot/core/word-feed";
import { createSnakeSession } from "@polyglot/core/word-snake";
import fs from "node:fs";

/** A lesson as web-api gives it, from the real files: the longest texts we have are the ones to look at. */
function grammarFixtures(long, ui) {
  const read = (file) => JSON.parse(fs.readFileSync(new URL(`../../../../content/en/topics/${file}.json`, import.meta.url), "utf8"));
  const name = long ? "link.reported-speech" : "verb.past-background";
  const topic = read(name);
  const text = read(`${name}.${ui === "ru" ? "ru" : "en"}`);
  const [lesson] = topic.lessons;
  const cell = (value) => (value.startsWith("@") ? text.labels[value.slice(1)] : value);
  const rule = {
    topicId: topic.id, title: text.title, form: topic.form, about: text.about, rule: text.rule,
    forms: topic.forms.map((row) => row.map(cell)),
    examples: topic.examples.map((example, index) => ({ text: example, meaning: text.examples[index] })),
    native: text.native, inEnglish: ui !== "ru", sources: topic.sources,
  };
  const words = { choice: text.choice, labels: text.labels, reasons: text.reasons };
  const shown = (exercise) => ({ ...exercise, hash: "audit" });
  const back = { ...words, topicId: topic.id, title: text.title, step: 0, dueOn: "2026-12-01", exercises: topic.reserve.slice(0, 3).map(shown) };
  const others = ["verb.past-perfect", "link.relative-extra", "noun.adjective-order"].map((other) => ({ other, topic: read(other), text: read(`${other}.${ui === "ru" ? "ru" : "en"}`) }));
  return {
    "GET /rules": {
      languages: long ? ["en", "de"] : ["en"], lang: "en",
      next: { lessonId: `${topic.id}/1`, title: text.title, about: text.about, part: long ? 1 : 0, mix: false, harder: long },
      offersLevelTest: true,
      returns: others.slice(0, 2).map((item) => ({ topicId: item.topic.id, title: item.text.title })),
      topics: others.map((item, index) => ({ id: item.topic.id, title: item.text.title, form: item.topic.form, about: item.text.about, group: item.topic.group, level: "B2", progress: ["begun", "sure", "new"][index] })),
    },
    "GET /rules/topic": { ...rule, extra: Object.values(text.extra), reasons: Object.values(text.reasons), lessonIds: topic.lessons.map(({ n }) => `${topic.id}/${n}`) },
    "GET /rules/lesson": {
      ...rule, ...words, id: `${topic.id}/1`, mix: false, can: text.can,
      notice: { text: lesson.notice.text, questions: lesson.notice.questions.map((item) => ({ ...item, ask: text.notice[item.id] })) },
      exercises: lesson.exercises.map(shown), own: { task: text.own["1"], samples: lesson.samples },
      warmUp: long ? back : null, part: 0, answers: {},
    },
    "GET /rules/return": back,
    "POST /rules/lesson": { finished: true },
    "POST /rules/return": { sure: false },
    "POST /report": null,
  };
}

const BUILT_MONSTER = { body: "pear", ears: "bunny", color: "violet", eyes: "uneven", brows: "raised", nose: "dog", mouth: "fang", mark: "freckles", hair: "mohawk", hairColor: "mint", glasses: "round", earrings: "drops" };

export function fixtures(long, ui = "en") {
  const W = long
    ? {
        word: "Donaudampfschifffahrtsgesellschaftskapitänswitwenrentenversicherung",
        tr: "пенсионноестраховкавдовыкапитанадунайскогопароходства",
        tr2: "Rechtsschutzversicherungsgesellschaften und Unabhängigkeitserklärungen",
        sentence:
          "Gleichberechtigungsgrundsatzverletzungen werden von Bundesverfassungsgerichtsentscheidungen regelmäßig thematisiert, insbesondere wenn Verwaltungsvorschriften unverhältnismäßig erscheinen.",
        dict: "Мой очень длинный словарь для путешествий по Европе и работы",
        user: "maximilian_alexander_von_hohenzollern_sigmaringen",
        url: "https://www.example-very-long-domain-name-for-testing.com/articles/2026/12/08/how-to-learn-languages-without-ever-stopping-forever",
      }
    : { word: "Hund", tr: "собака", tr2: "dog", sentence: "Der Hund schläft.", dict: "Travel", user: "anna", url: "https://example.com/a" };

  const languages = [
    { code: "en", name: "English", flag: "🇬🇧" },
    { code: "ru", name: "Русский", flag: "🇷🇺" },
    { code: "de", name: "Deutsch", flag: "🇩🇪" },
    { code: "cs", name: "Čeština", flag: "🇨🇿" },
    { code: "kk", name: "Қазақ тілі", flag: "🇰🇿" },
  ];
  const settings = {
    interfaceLang: ui,
    nativeLang: "ru",
    learningLangs: long ? ["de", "en", "cs", "kk"] : ["de", "en"],
    levels: { de: "B2", en: "A2", cs: "B1", kk: "C2" },
    interfaceLanguages: ["en", "ru", "de", "cs", "kk"],
    languages,
    notifications: {
      offered: true,
      enabled: true,
      times: ["09:00", "18:30"],
      type: "srs",
      batchSize: 5,
      timezone: "Europe/Prague",
      context: long ? W.sentence : null,
      channel: "bot",
      pushPublicKey: null,
      options: { types: ["suggested", "srs", "contextual", "expressions"], batchSizes: [3, 5, 10], maxTimes: 4 },
    },
  };
  const ex = { context: W.sentence, target: W.sentence, native: long ? W.tr + " " + W.tr : "Собака спит." };
  const target = (lang, text) => ({
    lang,
    text,
    expressionType: long ? "idiomatic_equivalent" : "literal",
    equivalentNote: long ? W.sentence : null,
    usageNote: long ? W.sentence : "Common word.",
    connotationWarning: long ? W.sentence : null,
    alternatives: long ? [W.tr, W.tr2] : ["пёс"],
    synonyms: long ? [W.tr, W.tr2, W.word] : ["пёс", "собачка"],
    examples: [ex, ex],
  });
  const card = {
    original: W.word,
    sourceLang: "de",
    targetLangs: ["ru", "en"],
    sentence: false,
    emoji: "🐕",
    nativeMeaning: W.tr,
    unverified: long,
    correction: long ? { original: W.word + "x", corrected: W.word, explanation: W.sentence } : null,
    sourceUsage: { headword: W.word, explanation: W.sentence, synonyms: long ? [W.word, W.tr2] : ["Köter"], examples: [ex] },
    translations: [target("ru", W.tr), target("en", W.tr2)],
    senses: null,
    savedEntryId: null,
    saveToken: "tok",
    inputType: "word",
    context: null,
    etymologyEligible: true,
    features: { clarification: true, mentor: true, etymology: true },
  };
  const review = { dueAt: "2026-12-10T00:00:00Z", intervalDays: 3, reviewCount: 2, mature: false };
  const entry = {
    id: 1,
    original: W.word,
    sourceLang: "de",
    emoji: "🐕",
    createdAt: "2026-12-01T10:00:00Z",
    translations: [
      { lang: "ru", text: W.tr },
      { lang: "en", text: W.tr2 },
    ],
    inputType: "word",
    nativeMeaning: W.tr,
    difficulty: "normal",
    sourceUsage: card.sourceUsage,
    details: [
      { ...target("ru", W.tr), review },
      { ...target("en", W.tr2), review },
    ],
  };
  const item = (i) => ({
    id: i,
    original: i % 3 === 0 ? W.sentence : i % 2 ? W.word : "Katze",
    sourceLang: i % 4 === 0 ? "cs" : "de",
    emoji: i % 2 ? "🐕" : null,
    createdAt: "2026-12-01T10:00:00Z",
    etymology: i === 1 && long ? W.sentence : null,
    etymologyEligible: true,
    speakLangs: ["de", "en"],
    translations: [
      { lang: "ru", text: i % 2 ? W.tr : "кошка" },
      { lang: "en", text: i % 2 ? W.tr2 : "cat" },
    ],
  });
  const dictionaries = [
    { id: 1, name: "Main", icon: "📘", isDefault: true, count: 128 },
    { id: 2, name: W.dict, icon: "✈️", isDefault: false, count: 12345, ...(process.env.REWARDS && { shared: true }) },
  ];
  const plans = [
    { name: "free", label: "Free", priceUsdCents: 0, translationLimit: 30, video: false, features: [], extensionDaily: 30, current: false, buyable: false },
    { name: "plus", label: "Plus", priceUsdCents: 500, translationLimit: null, video: true, features: ["photoTranslate", "mentor", "etymology"], extensionDaily: 150, current: true, buyable: false },
    {
      name: "pro",
      label: long ? "Professional Unlimited Plus" : "Pro",
      priceUsdCents: long ? 1050 : 1000,
      translationLimit: null,
      video: true,
      features: ["clarification", "pronunciation", "voiceInput", "photoTranslate", "mentor", "etymology"],
      extensionDaily: 300,
      current: false,
      buyable: true,
    },
  ];
  const level = long ? "C1" : "B2";
  const texts = skillTextLang(ui);
  const dayAt = (minutes) => {
    const [cards, words] = { 10: [10, 3], 30: [20, 5], 60: [40, 7] }[minutes];
    const all = Object.entries({ review: cards, words, learn: words, ...(minutes > 10 && { practice: 1 }) });
    const next = process.env.PATH_DONE === "1" ? all.length : all.findIndex(([id]) => id === (process.env.PATH_NEXT ?? "practice"));
    return all.map(([id, target], i) => ({ id, target, done: i < next, count: i < next ? target : 0 }));
  };
  const path = {
    languages: [
      {
        lang: "en",
        level: { title: long ? W.sentence : "You are between A2 and B1", text: long ? W.sentence : "Simple conversations are yours. Next: telling and explaining.", from: long ? "B2" : "B1" },
        tested: true,
        opensAt: null,
        plan: {
          goal: "B2",
          started: process.env.PATH_STARTED === "1",
          minutes: 30,
          arrivals: [
            { minutes: 10, tasks: dayAt(10), at: "2033-07-23T00:00:00Z" },
            { minutes: 30, tasks: dayAt(30), at: "2029-03-04T00:00:00Z" },
            { minutes: 60, tasks: dayAt(60), at: "2028-01-29T00:00:00Z" },
          ],
          tasks: dayAt(30),
          level,
          advice: {
            text: long
              ? `${W.sentence} ${W.sentence} ${W.sentence}`
              : "You studied almost every day and practised telling stories. Next, take up asking for advice: it is what your talks lacked.",
            focus: [],
            minutes: 10,
          },
          note: process.env.PATH_NOTE ? (long ? `${W.sentence} ${W.sentence}` : "I want to watch films without subtitles.") : null,
          month: long ? `${W.sentence} ${W.sentence} ${W.sentence}` : "This month you practised telling stories and explaining the way. The past tense came back more than once: \u201cI went yesterday\u201d.",
          summariesDue: [],
          short: null,
          // The real texts: C1 has the longest ones.
          stages: pathStages(process.env.PATH_SHELF ? "A1" : level).map((stage, at) => ({
            id: stage.id,
            title: stage.title[texts],
            skills: stage.skills.map(({ id, text, shelf }, index) => ({ id, ...text[texts], done: at === 0 && index < 2, ...(shelf && { shelf: shelfView(shelf, texts) }) })),
          })),
        },
      },
      { lang: "de", level: null, tested: false, opensAt: null, plan: null },
    ],
  };
  const video = { id: 1, videoId: "dQw4w9WgXcQ", channel: long ? "Easy Languages Channel Official" : "Easy German", title: long ? W.sentence : "Morning routine", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", durationSeconds: 754, language: "de", status: "completed", createdAt: "2026-12-01T10:00:00Z" };
  const article = { id: 1, title: long ? W.sentence : "Short news", url: W.url, siteName: long ? "Frankfurter Allgemeine Zeitung Online Edition" : "FAZ", language: "de", wordCount: 1234, truncated: long, status: "completed", createdAt: "2026-12-01T10:00:00Z" };
  const phrase = (i) => ({ id: i, phrase: i % 2 ? W.word : "gut", nativeTranslation: W.tr, emoji: "🙂", type: "noun", level: "B2", context: W.sentence, timestampSeconds: 61 * i, saved: i === 2 });

  const mistake = {
    id: 1,
    source: "conversation",
    sessionId: "1",
    lang: "de",
    context: long ? W.sentence : "Ich habe gegangen.",
    fragment: "habe",
    correction: "bin",
    category: "tense",
    categoryLabel: "Tense",
    explanation: W.sentence,
    example: "Ich bin gegangen.",
    streak: 1,
    resolved: false,
    createdAt: "2026-12-01T10:00:00.000Z",
  };
  return {
    "GET /auth/config": { botId: 1, devLogin: true, googleClientId: null, passkey: false },
    "GET /auth/methods": { methods: ["telegram"] },
    "GET /conversations": {
      remainingSec: long ? 17_940 : 180,
      limited: false,
      voices: ["sarah", "laura", "alice", "george", "brian", "daniel"],
      scenes: ["smallTalk", "myDay", "plans", "work", "interview", "travel", "movies"],
      tones: ["formal", "slang", "street", "funny", "ironic", "strict", "gentle", "posh"],
      maxToneChars: 80,
      fixedVoiceLangs: ["kk"],
      timing: { pauseMs: 700, helpAfterMs: 8000, maxTurnSec: 60 },
      items: [
        { id: "a", lang: "de", topic: long ? W.sentence : "travel", status: "reviewed", speechSec: 240, startedAt: "2026-12-08T10:00:00Z", turnCount: 12, mistakeCount: long ? 128 : 3 },
        { id: "b", lang: "en", topic: null, status: "reviewed", speechSec: 60, startedAt: "2026-12-07T19:30:00Z", turnCount: 4, mistakeCount: 0 },
      ],
    },
    "GET /lessons": {
      // The long lens also shows a plan without lessons, with its notice in the longest strings.
      lessonsLeft: long ? 0 : 5,
      lessonLimit: long ? 0 : 8,
      maxLessonMin: 60,
      items: [
        { id: "l1", lang: "de", status: "reviewed", speechSec: 2400, startedAt: "2026-12-20T17:00:00Z", turnCount: 140, mistakeCount: long ? 128 : 6 },
        { id: "l2", lang: "en", status: "ended", speechSec: 30, startedAt: "2026-12-18T09:00:00Z", turnCount: 2, mistakeCount: 0 },
      ],
    },
    "POST /lessons": { id: "l9", lang: "de", source: "tab" },
    "POST /lessons/l9/chunk": {
      line: { turnId: 1, role: "assistant", text: long ? W.sentence : "Was hast du gestern gemacht?", mistakes: [] },
    },
    "POST /lessons/l9/end": {
      id: "l9",
      lang: "de",
      topic: null,
      status: "reviewed",
      speechSec: 2400,
      startedAt: "2026-12-21T10:00:00Z",
      review: { summary: W.sentence, naturalPhrases: [{ phrase: W.sentence, meaning: W.tr }], newWords: [{ phrase: W.word, meaning: W.tr }] },
      turns: [
        { id: 1, role: "assistant", text: "Was hast du gestern gemacht?" },
        { id: 2, role: "user", text: long ? W.sentence : "Ich habe gestern in Park gegangen." },
      ],
      mistakes: [{ id: 5, turnId: 2, fragment: "habe", correction: "bin", category: "tense", explanation: W.sentence, example: "Ich bin gegangen." }],
    },
    "GET /me": { id: 1, firstSteps: process.env.FIRST_STEPS ? { setupDone: false, picked: false, levelTested: false, planBegun: false, ...(process.env.FIRST_STEPS === "1" ? {} : JSON.parse(process.env.FIRST_STEPS)) } : null, installOfferDue: true, username: W.user, plan: "free", planLabel: "Free", onboarded: true, interfaceLang: ui, friendRequests: 1, newWords: 2, newReactions: 1, dictionaryInvites: 1, newRewards: process.env.REWARDS ? ["fox", "team_squad"] : [], showsProgress: true, features: { progress: true }, offersLevelTest: Boolean(process.env.LEVEL), learnsByPath: process.env.PATH_CHOICE === "free" ? false : null, learningTopics: !process.env.TOPICS ? [] : long ? ["interview", "Gemeinschaftsproduktionsgesellschaften", "moving", "business", "it"] : ["it", "biology"], access: { radio: "ok", memes: "ok", rules: "ok", path: "ok", shortRoute: "ok", lesson: "ok", mistakes: "ok", talk: "ok", video: "ok", clarification: "ok", pronunciation: "ok", voiceInput: "ok", photoTranslate: "ok", mentor: "ok", etymology: "ok", ...(process.env.ACCESS ? JSON.parse(process.env.ACCESS) : {}) }, profile: process.env.MONSTER === "own" ? { nickname: long ? "WWWWWWWWWWWWWWWWWWWW" : "Bublik", monster: BUILT_MONSTER } : null },
    "GET /friends": { items: ["incoming", "friend", "friend", "outgoing"].map((state, i) => ({ id: i + 2, state, newWords: i === 1 ? 2 : 0, newReactions: i === 2 ? 3 : 0, nickname: long ? "WWWWWWWWWWWWWWWWWWWW" : ["Bagel", "Brave Crab", "Bodrý Krab", "Fluffy Bagel"][i], monster: ["pear", "ghost", "round", "cube"].map((body) => ({ ...BUILT_MONSTER, body }))[i] })) },
    "GET /dictionary-invitations": { items: [{ sharedId: 1, name: long ? "W".repeat(32) : "Kitchen", icon: "🍳", words: long ? 500 : 12, admin: { nickname: long ? "W".repeat(20) : "Brave Crab", monster: BUILT_MONSTER } }] },
    "GET /rewards": { days: long ? 3 : 8, addedToday: !long, earned: long ? [] : ["fox", "owl", "team_squad", "study_torch", "study_compass"] },
    "POST /rewards/seen": null,
    "POST /dictionaries/2/entries": ({ entryIds }) => ({ added: entryIds.length, full: false }),
    "GET /dictionaries/2/people": {
      team: { days: 6 },
      admin: true,
      people: ["admin", "member", "invited"].map((role, i) => ({ id: i + 20, role, nickname: long ? "W".repeat(20) : ["Bagel", "Brave Crab", "Bodrý Krab"][i], monster: BUILT_MONSTER })),
    },
    "GET /friends/3": { dictionaries: [{ id: 2, name: long ? "W".repeat(32) : "Kitchen", icon: "🍳", joined: true }, { id: 3, name: "Travel", icon: null, joined: false }], progress: { words: long ? 12480 : 120, mature: long ? 10240 : 35, activeDays: 14, rewards: long ? ["fox", "owl", "wolf", "bear", "lion", "dragon", "team_squad", "team_crew", "team_legion"] : ["fox", "team_squad"] } },
    "GET /friends/3/words": {
      friend: { id: 3, state: "friend", nickname: long ? "WWWWWWWWWWWWWWWWWWWW" : "Brave Crab", monster: { ...BUILT_MONSTER, body: "ghost" } },
      more: true,
      words: [
        { id: 3, mine: false, original: long ? W.sentence : "pod", sourceLang: "cs", emoji: "🏰", meanings: [{ lang: "ru", text: W.tr }, { lang: "de", text: W.word }], savesAs: long ? W.word : null, reaction: null, saved: false, createdAt: "2026-12-21T10:00:00Z" },
        { id: 2, mine: true, original: W.word, sourceLang: "de", emoji: "🏰", meanings: [{ lang: "ru", text: W.tr }], savesAs: null, reaction: "🤯", saved: false, createdAt: "2026-12-20T10:00:00Z" },
        { id: 1, mine: false, original: W.word, sourceLang: "de", emoji: null, meanings: [{ lang: "ru", text: W.tr }], savesAs: null, reaction: "👍", saved: true, createdAt: "2026-12-20T09:00:00Z" },
      ],
    },
    "POST /friends/3/words/seen": { newWords: 0, newReactions: 0 },
    "POST /friends/invite": { token: "audit" },
    "GET /path/history": (_, query) => {
      const lang = long ? "de" : "en";
      const talk = [
        { role: "assistant", content: long ? W.sentence : "So, what happened?", meaning: W.tr },
        { role: "user", content: long ? W.sentence : "I have went there last summer", better: { said: "I have went", say: long ? W.sentence : "I went" } },
      ];
      const words = Array.from({ length: long ? 40 : 4 }, (_, i) => (i % 3 ? W.word : W.tr));
      const scene = (kind = "scene") => ({
        kind, lang, skill: "B2.1.1", title: long ? W.sentence : "Рассказать историю из своей жизни",
        aims: [1, 2, 3].map((n) => ({ aim: long ? W.sentence : `Aim ${n}`, said: long ? W.sentence : "It happened last summer" })),
        better: [{ said: "I have went", say: long ? W.sentence : "I went" }],
        lines: talk,
      });
      const level = { kind: "level", lang, title: long ? W.sentence : "You are between A2 and B1", text: W.sentence };
      return query.get("month")
        ? { month: "2026-11", earlier: null, days: [{ day: "2026-11-30", items: [level] }] }
        : {
            month: "2026-12", earlier: "2026-11",
            days: [
              { day: "2026-12-26", items: [{ kind: "repeated", lang, words }, { kind: "saved", lang, words }, { kind: "learnt", lang: "cs", words }, scene(), { kind: "step", lang: "cs", skill: "B2.1.2", title: long ? W.sentence : "Описать вещь так, чтобы её узнали" }, { kind: "week", lang, text: W.sentence }] },
              { day: "2026-12-24", items: [{ kind: "repeated", lang, words: [W.word] }, { kind: "month", lang, text: W.sentence }] },
            ],
          };
    },
    "GET /path/together": {
      companions: ["asks", "together", "together", "asked"].map((state, i) => ({
        id: i + 2,
        state,
        nickname: long ? "WWWWWWWWWWWWWWWWWWWW" : ["Brave Crab", "Quiet Fox", "Old Owl", "Red Lynx"][i],
        monster: { ...BUILT_MONSTER, ...(i % 2 ? { body: "ghost" } : {}) },
        climb: state === "together" ? { studiedToday: i === 1, places: [{ lang: i === 1 ? "en" : "de", level: "B1", stepsDone: i * 2, steps: 18 }] } : null,
      })),
    },
    "PUT /path/together/7": {
      companions: [{ id: 7, state: "asked", nickname: long ? "WWWWWWWWWWWWWWWWWWWW" : "Calm Bear", monster: BUILT_MONSTER, climb: null }],
    },
    "DELETE /path/together/7": { companions: [] },
    "GET /path/together/friends": { friends: [{ id: 7, nickname: long ? "WWWWWWWWWWWWWWWWWWWW" : "Calm Bear", monster: BUILT_MONSTER }] },
    "POST /path/together/link": { token: "c.audit" },
    "POST /friends/invite/word": { token: "w.audit", word: { original: W.word, sourceLang: "de", emoji: "🏰", meanings: [{ lang: "ru", text: W.tr }] } },
    "POST /friends/invite/open": ({ token }) => ({
      status: "open",
      inviter: { nickname: long ? "WWWWWWWWWWWWWWWWWWWW" : "Brave Crab", monster: { ...BUILT_MONSTER, body: "ghost" } },
      climb: token.startsWith("c."),
      word: token.startsWith("c.") ? null : { original: W.word, sourceLang: "de", emoji: "🏰", meanings: [{ lang: "ru", text: W.tr }, { lang: "cs", text: W.word }] },
    }),
    "POST /promo/check": { status: "open", features: long ? ["etymology", "clarification", "pronunciation", "voiceInput", "mentor"] : ["etymology"], days: 60 },
    "POST /promo/activate": { status: "granted", features: ["etymology"], expiresAt: "2027-02-21T00:00:00Z" },
    "GET /settings": settings,
    "PATCH /settings/notifications": (patch) => ({ ...settings, notifications: { ...settings.notifications, ...patch } }),
    "PATCH /settings": (patch) => ({ ...settings, ...patch, levels: { ...settings.levels, ...patch.levels } }),
    "GET /extensions/sections": {
      sections: [
        { id: "translation", mode: "auto" },
        { id: "meaning", mode: "tap" },
        { id: "about", mode: "tap" },
        { id: "etymology", mode: "tap" },
        { id: "synonyms", mode: "off" },
        { id: "examples", mode: "off" },
        { id: "usage", mode: "off" },
      ],
      locked: ["etymology"],
    },
    "GET /extensions/history": {
      items: [
        { id: 2, text: long ? W.sentence.slice(0, 60) : "pod", translation: long ? W.sentence : "под", context: "Every pod gets its own IP address.", url: "https://example.com/docs", title: long ? W.sentence : "Services — Docs", lookedUpAt: "2026-12-20T10:00:00Z" },
        { id: 1, text: "node", translation: null, context: null, url: null, title: null, lookedUpAt: "2026-12-19T10:00:00Z" },
      ],
      more: long,
    },
    "GET /extensions": { items: [{ id: 1, browser: "Chrome", createdAt: "2026-12-01T10:00:00Z", lastUsedAt: "2026-12-20T10:00:00Z" }] },
    "GET /settings/card": { synonyms: true, example: true, hint: false },
    "GET /template": { fields: { synonyms: true, examples: true, alternatives: false, equivalentNote: true, connotationWarning: true }, custom: long },
    "POST /template/preview": { ...card, translations: [card.translations[0]] },
    "POST /plan/renewal": { renews: false },
    "GET /plan": {
      current: { name: "plus", label: "Plus", translationLimit: null, features: ["mentor"], periodEnd: "2027-01-01T00:00:00Z", trial: false, renews: true },
      personal: [{ features: long ? ["etymology", "clarification", "mentor"] : ["extension", "etymology"], limits: { extension: { count: 100, window: "day" } }, expiresAt: "2027-02-21T00:00:00Z" }, ...(long ? [{ features: ["voiceInput"], expiresAt: null }] : [])],
      plans,
      checkout: true,
      upgradeUrl: "https://t.me/bot",
    },
    "GET /dictionaries": { items: dictionaries },
    "GET /dictionary": { items: [1, 2, 3, 4, 5, 6].map(item), audio: "ok", dictionary: dictionaries[process.env.SHARED ? 1 : 0], cover: process.env.REWARDS || process.env.SHARED ? { teamDays: Number(process.env.REWARDS ?? 0), sharedId: Number(process.env.COVER ?? 1), people: Array.from({ length: Number(process.env.TEAM ?? (long ? 10 : 3)) }, (_, i) => ({ id: i + 1, nickname: long ? `${"Wolfgang".repeat(2)}${i}` : `wolf${i}`, relation: ["me", "friend", "member"][Math.min(i, 2)], monster: { ...BUILT_MONSTER, body: ["pear", "ghost", "round", "cube"][i % 4] } })) } : null, total: long ? 12345 : 6, page: 1, pageSize: 20 },
    "GET /dictionary/1": entry,
    "GET /loader/translate": { emoji: ["🤔"], stages: [["Thinking…"]] },
    "POST /translate": card,
    "POST /photo/words": { sourceLang: "de", canSave: true, words: [{ text: "Schweinebraten", translation: long ? W.tr : "жаркое" }, { text: "Forelle", translation: "форель" }, { text: "Blattsalat", translation: "салат" }] },
    // The places of the texts on `photoPage` of audit.mjs.
    "POST /photo/translate": {
      sourceLang: "tr",
      otherLangs: long ? ["az", "tk", "gag"] : [],
      blocks: [
        ["Anadolu Sofrası", "Анатолийский стол", 0.22, 0.06, 0.56, 0.05],
        ["Mercimek çorbası", "Чечевичный суп", 0.1, 0.2, 0.36, 0.033],
        ["Izgara levrek, roka salatası ile", long ? W.tr : "Сибас на гриле с салатом из рукколы", 0.1, 0.28, 0.62, 0.033],
        ["Yanınızda çocuk varsa lütfen elini bırakmayınız.", long ? W.sentence : "Если с вами ребёнок, держите его за руку.", 0.1, 0.38, 0.8, 0.075],
        ["Çıkış", "Выход", 0.36, 0.56, 0.28, 0.07],
      ].map(([text, translation, x, y, width, height]) => ({ text, translation, box: { x, y, width, height } })),
    },
    "POST /photo/lookup": { text: "Knödeln", sourceLang: "de", translation: "кнедлики", saved: false, canSave: true },
    "POST /photo/save": { entryId: 1 },
    "POST /translate/etymology": { etymology: W.sentence },
    ...grammarFixtures(long, ui),
    "GET /path": path,
    "PUT /path": ({ skill, minutes, practicedToday, note, short, level: from }) => ({
      languages: path.languages.map((item) => {
        if (!item.plan) return item;
        const tasks = (minutes ? dayAt(minutes) : item.plan.tasks).map((task) => (task.id === "practice" && practicedToday ? { ...task, done: true, count: 1 } : task));
        const stages = item.plan.stages.map((stage) => ({ ...stage, skills: stage.skills.map((one) => (one.id === skill?.id ? { ...one, done: skill.done } : one)) }));
        const named = from === undefined ? item.level : { ...item.level, from };
        return { ...item, level: named, plan: { ...item.plan, minutes: minutes ?? item.plan.minutes, note: note ?? item.plan.note, short: short ? { days: short, day: 1, over: false, practised: [] } : null, tasks, stages } };
      }),
    }),
    // Every line of the learner gets one more aim done.
    // With a shelf, the first line tells nothing of the thing, the second its looks, the third what is inside.
    "POST /path/scene": ({ lines, skill, mine }) => {
      const things = findSkill(skill)?.skill.shelf?.things ?? [];
      const like = [() => true, () => true, ({ color, size }) => color === things[mine].color && size === things[mine].size, (thing) => thing === things[mine]];
      const said = lines.filter(({ role }) => role === "user").map(({ content }) => content);
      return {
        reply: long ? W.sentence : "I'm sorry to hear that. What exactly is wrong with your room?",
        meaning: long ? W.sentence : "Мне очень жаль. Что именно не так с вашим номером?",
        aims: [0, 1, 2].map((index) => said[index] ?? null),
        ...(things.length > 0 && { left: things.flatMap((thing, index) => (like[Math.min(said.length, 3)](thing) ? [index] : [])) }),
        better: said.length === 1 ? { said: long ? W.sentence : "is not work", say: long ? W.sentence : "isn't working" } : null,
        hints: [
          { text: long ? W.sentence : "The heating isn't working.", meaning: long ? W.sentence : "Отопление не работает." },
          { text: long ? W.sentence : "Could I have another room?", meaning: long ? W.sentence : "Можно мне другой номер?" },
        ],
        words: [
          { text: long ? W.word : "heating", meaning: long ? W.tr : "отопление" },
          { text: long ? W.tr2 : "to move to another room", meaning: long ? W.tr2 : "переехать в другой номер" },
        ],
      };
    },
    "POST /path/words": { entryId: 1 },
    "PUT /path/choice": {},
    "PUT /path/topics": {},
    "POST /path/level": ({ answers }) =>
      answers.length >= 6
        ? { status: "done", title: "Вы между A2 и B1", text: W.sentence }
        : {
            status: "ask",
            questions: [1, 2, 3, 4, 5, 6].map((n) => ({
              id: `de-A2-${n}`,
              sentence: long ? `${W.sentence} ___ ${W.sentence}` : "Gestern ___ ich ins Kino gegangen.",
              options: long ? [W.sentence, "Donaudampfschifffahrtsgesellschaft", "bin"] : ["bin", "habe", "werde"],
            })),
          },
    "GET /mistakes/due": { dueCount: long ? 1234 : 3, resolveStreak: 3, items: [mistake] },
    "GET /mistakes": {
      items: [mistake, { ...mistake, id: 2, source: "grammar_check" }],
      nextOffset: 2,
      dueCount: long ? 1234 : 3,
      resolveStreak: 3,
      totals: { open: long ? 12345 : 4, resolved: 2 },
      categories: [
        { category: "tense", label: long ? W.sentence : "Tense", count: long ? 12345 : 3 },
        { category: "article", label: "Article", count: 1 },
      ],
    },
    "GET /progress": { enabled: true, known: long ? 109877 : 38, learning: long ? 12345 : 50, activeDays: 14 },
    "GET /review/next": {
      card: {
        entryId: 1,
        ahead: false,
        front: { headword: W.word, synonyms: long ? [W.word, W.tr2] : ["Köter"], example: W.sentence, hint: long ? W.sentence : "animal", available: { synonyms: true, example: true, hint: true } },
        detail: entry,
        audio: { langs: ["de"], access: "ok" },
      },
      dueCount: long ? 4321 : 5,
    },
    "GET /word-of-day": {
      word: { id: 1, lang: long ? "kk" : "de", text: long ? "дәлелсіз айыптаудан қорғалған" : "der Regenbogen", translations: [{ lang: "ru", text: long ? W.tr : "радуга" }, { lang: "en", text: long ? W.tr2 : "rainbow" }], meaning: long ? W.sentence : "разноцветная дуга на небе после дождя", example: { target: long ? W.sentence : "Nach dem Regen sahen wir einen Regenbogen.", native: long ? W.sentence : "После дождя мы увидели радугу." }, entryId: null, audio: "ok" },
    },
    "POST /games/snake": {
      audio: "ok",
      game: createSnakeSession({
        seed: "audit",
        languageCode: long ? "all" : "de",
        level: "C1",
        items: [
          { entryId: 1, answer: long ? "keine Ahnung haben" : "das Haus", clue: long ? W.sentence : "дом", kind: "expression" },
          { entryId: null, starterId: "bottle", answer: "Flasche", clue: W.tr, kind: "word" },
          { entryId: 3, answer: "die Katze", clue: "кошка", kind: "expression" },
        ].map((item, i) => (long ? { ...item, lang: ["kk", "de", "de"][i] } : item)),
      }),
    },
    "POST /games/snake/starters": { entryId: 900 },
    "POST /games/run/phrases/saved": ({ ids }) => ({ ids: ids.slice(0, 1) }),
    "POST /games/run/phrases": { entryId: 901 },
    "POST /games/slope/phrases/saved": ({ ids }) => ({ ids: ids.slice(0, 1) }),
    "POST /games/slope/phrases": { entryId: 902 },
    "POST /games/lock/phrases/saved": ({ ids }) => ({ ids: ids.slice(0, 1) }),
    "POST /games/lock/phrases": { entryId: 904 },
    "POST /games/radio/phrases/saved": ({ ids }) => ({ ids: ids.slice(0, 1) }),
    "POST /games/radio/phrases": { entryId: 904 },
    "POST /games/radio/words": { entryId: 905 },
    "POST /games/memes/words": { entryId: 903 },
    // The audit first writes in another language, then in English (memesWalk).
    "POST /games/memes/descriptions": ({ description }) =>
      description.includes("Кот")
        ? { status: "other_language" }
        : {
            status: "described",
            comment: long ? `${W.sentence} ${W.sentence}` : "Вы хорошо описали картинку. Добавьте, почему это смешно.",
            fixes: long
              ? [1, 2, 3].map((i) => ({ said: `${W.word} ${i}`, better: W.word, why: W.sentence }))
              : [{ said: "The animal look", better: "The animal looks", why: "После he, she, it у глагола есть -s." }],
            natural: long ? `${W.sentence} ${W.sentence}` : "The animal looks completely fed up, and that is exactly how we all feel on Mondays.",
            words: long
              ? [W.word, W.tr2, `${W.word} 2`, `${W.tr2} 2`].map((text) => ({ text, meaning: W.sentence }))
              : [{ text: "fed up", meaning: "сыт по горло" }, { text: "exactly", meaning: "именно" }],
          },
    // By ear the options are what the words mean, the same words in another language left out.
    "POST /games/feed": ({ byEar }) => ({
      audio: "ok",
      game: createFeedSession(
        [
          // 48 letters is the longest clue the server deals (MAX_CLUE_LETTERS).
          { entryId: 1, answer: "die Katze", clue: long ? "достопримечательность, заслуживающая посещения" : "кошка", due: true, traps: [["kočka", "cs", "кошка"], ["der Hund", "de", "собака"]] },
          { entryId: null, starterId: "bottle", answer: long ? "das Schwimmbad" : "Flasche", clue: W.tr, due: false, traps: [["láhev", "cs", W.tr], ["die Großmutter", "de", "бабушка"]] },
          { entryId: null, starterId: "tree", answer: "der Baum", clue: "дерево", due: false, traps: [["strom", "cs", "дерево"], ["das Haus", "de", "дом"]] },
          { entryId: 4, answer: "das Haus", clue: "дом", due: true, traps: [["dům", "cs", "дом"], ["der Baum", "de", "дерево"]] },
        ].map(({ traps, ...item }, i) => {
          const options = traps.map(([text, lang, meaning]) => ({ text, lang, meaning }));
          options.splice(i % 3, 0, { text: item.answer, lang: "de", meaning: item.clue });
          if (!byEar) return { ...item, lang: "de", options, right: i % 3, elsewhere: true };
          // A sweet holds at most 24 letters, no word of them over 11.
          const others = [["окно", "das Fenster"], ["бабушка", "die Großmutter"], ["дом", "das Haus"]];
          const texts = long ? ["неприятный", "добрый вечер, коллега", "расписание"] : others.map(([text], n) => (n === i % 3 ? item.clue : text));
          const meanings = texts.map((text, n) => ({ text, meaning: n === i % 3 ? item.answer : others[n][1], lang: "ru" }));
          return { ...item, lang: "de", byEar, options: meanings, right: i % 3, elsewhere: true };
        }),
      ),
    }),
    "POST /games/explain": {
      audio: "ok",
      game: {
        languageCode: "de",
        items: [
          { entryId: 1, answer: long ? W.word : "das Haus", clue: long ? W.sentence : "дом", kind: "word", elsewhere: true },
          { entryId: null, starterId: "bottle", answer: "Flasche", clue: W.tr, kind: "word" },
        ],
        opener: "Das ist etwas, das",
      },
    },
    "POST /games/explain/words": { entryId: 901 },
    // The audit first misses, then says "Dach" and is understood (explainWalk).
    "POST /games/explain/descriptions": ({ description }) => ({
      status: description.includes("Dach") ? "guessed" : "missed",
      guesses: description.includes("Dach") ? [long ? W.word : "Haus"] : long ? [W.word, W.tr2, W.word] : ["Hotel", "Zelt"],
      swaps: long
        ? [{ said: description.split(" ")[0], better: W.word, meaning: W.sentence }]
        : description.includes("Dach")
          ? []
          : [{ said: "dort", better: "in Räumen", meaning: "in rooms" }],
      helpers: long
        ? [1, 2].map((n) => ({ text: `${W.word} ${n}`, meaning: W.sentence }))
        : [
            { text: "das Gebäude", meaning: "building" },
            { text: "wohnen", meaning: "to live somewhere" },
          ],
      definition: long ? W.sentence : "ein Gebäude, in dem Menschen wohnen",
      example: long ? W.sentence : "Das Haus hat einen kleinen Garten.",
    }),
    "GET /onboarding": { onboarded: false, step: 0 },
    "GET /onboarding/words": {
      audio: "ok",
      words: (() => {
        const met = [
          { starterId: "bottle", answer: "Flasche", clue: long ? W.tr2 : "бутылка" },
          { starterId: "tree", answer: "Baum", clue: long ? W.tr2 : "дерево" },
          { starterId: "house", answer: "Haus", clue: "дом" },
        ].map((item) => ({ entryId: null, ...item, lang: "de", due: false }));
        const feed = createFeedSession(
          met.map((item, i) => {
            const options = [{ text: long ? "das Schwimmbad" : "Hund", lang: "de", meaning: "собака" }, { text: "Katze", lang: "de", meaning: "кошка" }];
            options.splice(i, 0, { text: item.answer, lang: "de", meaning: item.clue });
            return { ...item, options, right: i };
          }),
        );
        const items = met.slice(1).map((item) => ({ ...item, kind: "word", level: "A1" }));
        return { feed: { ...feed, goal: met.length }, snake: createSnakeSession({ seed: "audit", languageCode: "de", level: "A1", items }) };
      })(),
    },
    "POST /onboarding/words": ({ id }) => ({ entryId: { bottle: 910, tree: 911, house: 912 }[id] }),
    "POST /onboarding/complete": {
      trial: { days: 7, words: 100, extraDays: 7 },
      offer: {
        plan: "pro",
        label: long ? "Professional" : "Pro",
        firstMonthCents: long ? 525 : 500,
        fullPriceCents: long ? 1050 : 1000,
        endsAt: new Date(Math.ceil(Date.now() / 86400000) * 86400000).toISOString(),
        features: ["clarification", "pronunciation", "voiceInput", "photoTranslate", "mentor", "etymology"],
        renews: true,
      },
    },
    "POST /translate/save": { entryId: 1 },
    "GET /word-picker/presets": {
      presets: ["dark-past", "self-contradicting", "said-vs-meant", "hidden-sting", "beyond-very", "born-online", "false-friends", "added-in-admin"].map((slug, i) => ({
        id: i + 1,
        slug,
        title: long ? "Грамматика, которой нет в вашем родном языке" : ["Untranslatable", "False friends"][i % 2],
        langs: [{ code: "de", flag: "🇩🇪", name: "Deutsch" }, { code: "en", flag: "🇬🇧", name: "English" }],
      })),
      noLanguage: false,
    },
    "POST /word-picker/sets": {
      status: "generated",
      audio: "ok",
      run: { id: 1, presetId: 1, title: "Untranslatable", lang: { code: "de", flag: "🇩🇪", name: "Deutsch" } },
      items: [1, 2, 3].map((i) => ({ id: i, word: i % 2 ? W.word : "Zug", nativeTranslation: W.tr, emoji: "🚆", type: "noun", level: "A2", exampleTarget: W.sentence, exampleNative: W.tr, note: long ? W.sentence : null, saved: i === 2, entryId: i === 2 ? 5 : null })),
    },
    "GET /videos": {
      videos: [video, { ...video, id: 2, status: "processing", title: null, channel: null }],
      page: 1,
      totalPages: 2,
      suggestions: [{ lang: "de", index: 0, title: long ? W.sentence : "Easy German", channel: long ? "Easy Languages Channel Official" : "Easy German", videoId: "dQw4w9WgXcQ", flag: "🇩🇪", liked: false, recommended: false }],
      creators: [{
        lang: "de",
        groups: ["recommended", "life", "talk", "knowledge", "leisure", "languages", "streamers"].map((group) => ({ group, creators: [1, 2, 3, 4, 5, 6].map((i) => ({ id: `${group}${i}`, channelId: `${group}${i}`, liked: group === "recommended" && i === 1, recommended: group === "recommended", name: long ? (i % 2 ? "Very Long Creator Name Channel" : "Gemeinschaftsproduktionsgesellschaft") : "Easy German", avatarUrl: i % 2 ? "https://yt3.ggpht.com/audit" : null, about: i === 3 ? null : long ? W.sentence : "Street interviews" })) })),
        fresh: [1, 2, 3, 4].map((i) => ({ videoId: `dQw4w9WgXa${i}`, title: video.title, channel: video.channel, durationSeconds: 723, liked: false, recommended: true, views: 1234567, channelAvatarUrl: "https://yt3.ggpht.com/audit", url: W.url })),
      }],
    },
    "PUT /videos/likes": {},
    "POST /videos/channels": { status: "added", name: W.word },
    "POST /videos/title": { translation: W.sentence },
    "GET /videos/fresh": { videos: [] },
    "GET /videos/creators": { abouts: { talk3: W.sentence } },
    "GET /videos/search": { videos: [1, 2].map((i) => ({ videoId: `dQw4w9WgXc${i}`, title: video.title, channel: video.channel, durationSeconds: 3723, liked: false, recommended: false, views: i === 1 ? 1234567 : null, channelAvatarUrl: "https://yt3.ggpht.com/audit", url: W.url })) },
    // Still being extracted: its page shows the wait.
    "GET /videos/2": { video: { ...video, id: 2, status: "processing", createdAt: new Date(Date.now() - 20_000).toISOString() }, page: 1, totalPages: 1, totalPhrases: 0, phrases: [] },
    "GET /videos/1": { video, page: 1, totalPages: 3, totalPhrases: 23, phrases: [1, 2, 3].map(phrase) },
    "GET /articles": { articles: [article, { ...article, id: 2, status: "failed" }], page: 1, totalPages: 1 },
    "GET /articles/1": { article, page: 1, totalPages: 1, phrases: [1, 2, 3].map(phrase) },
    "POST /expressions": { expression: { expression: long ? W.sentence : "Daumen drücken", translation: W.tr, meaning: W.sentence, sourceKind: "idiom", sourceTitle: null, example: W.sentence, lang: "de", audio: { access: "ok", token: "expression" } } },
    "POST /grammar-check": {
      status: "checked",
      language: "de",
      correctedText: W.sentence,
      naturalAlternative: long ? W.sentence : null,
      errors: [{ fragment: W.word, correction: W.word, category: "spelling", categoryLabel: "Spelling", explanation: W.sentence, example: W.sentence }],
    },
    "POST /mentor/chat": { question: "q", answer: long ? `<p>${W.sentence}</p><p><b>${W.word}</b></p>` : "<p>Hello!</p>" },
  };
}

/**
 * The translate card as web-api streams it (NDJSON), stage by stage, so the audit can measure how the card moves
 * while it fills in: the word and its languages first, then the quick answer (every translation with its synonyms),
 * the word's emoji and meaning, each language's notes and examples, the note about the word itself, and the signed
 * card last. Each stage waits past the 500ms after a key press that layout-shift scoring ignores.
 */
export function translateStream(card) {
  const bare = (target) => ({ ...target, expressionType: null, equivalentNote: null, usageNote: null, connotationWarning: null, alternatives: [], examples: [] });
  const header = { ...card, emoji: null, nativeMeaning: null, unverified: false, sourceUsage: null, translations: [], senses: null, saveToken: undefined };
  const quick = { ...header, translations: card.translations.map(bare), sourceUsage: { headword: null, explanation: "", synonyms: card.sourceUsage.synonyms, examples: [] } };
  const meta = { ...quick, emoji: card.emoji, nativeMeaning: card.nativeMeaning };
  const languages = { ...meta, translations: card.translations, unverified: card.unverified };
  const usage = { ...languages, sourceUsage: card.sourceUsage };
  return [
    { delay: 700, line: { type: "preview", card: header } },
    { delay: 700, line: { type: "preview", card: quick } },
    { delay: 600, line: { type: "preview", card: meta } },
    { delay: 600, line: { type: "preview", card: languages } },
    { delay: 600, line: { type: "preview", card: usage } },
    { delay: 500, line: { type: "done", card } },
  ];
}

/** The card as web-api sends it: without the folded parts of a studied language, each answered when it is opened. */
export function withLazyDetails(answers) {
  const card = answers["POST /translate"];
  const native = answers["GET /settings"].nativeLang;
  const { sourceUsage } = card;
  return {
    ...answers,
    "POST /translate": {
      ...card,
      deferredDetails: ["source", ...card.translations.map(({ lang }) => lang).filter((lang) => lang !== native)],
      sourceUsage: { ...sourceUsage, explanation: "", examples: [] },
      translations: card.translations.map((shown) =>
        shown.lang === native ? shown : { ...shown, usageNote: null, connotationWarning: null, alternatives: [], examples: [] },
      ),
    },
    "POST /translate/details": ({ part }) => ({
      part,
      sourceUsage: part === "source" ? sourceUsage : null,
      translation: card.translations.find(({ lang }) => lang === part) ?? null,
      saveToken: card.saveToken,
    }),
  };
}
