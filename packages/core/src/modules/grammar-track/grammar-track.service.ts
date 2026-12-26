/**
 * The grammar track (Task 102, 05): topics written beforehand, one next lesson, and topics that come back by themselves.
 * The site shows what comes from here and decides nothing itself.
 */
import type { PlacementRepository } from "../../ports/placement.repository.js";
import type { StudyContentRepository, StudyMark, StudyTopicRow } from "../../ports/study-content.repository.js";
import type {
  GrammarTopicState,
  StudyProgress,
  StudyProgressRepository,
} from "../../ports/study-progress.repository.js";
import type { SubscriptionPlan } from "../../ports/user.repository.js";
import { grade } from "../exercises/grade.js";
import type { Exercise } from "../exercises/types.js";
import { creditEffort } from "../momentum/momentum.recording.js";
import type { MomentumService } from "../momentum/momentum.service.js";
import { grammarLevel, hasPlacementTest, placementOf } from "../placement/placement.service.js";
import {
  afterReturn,
  dueTopics,
  firstReturn,
  LESSON_PARTS,
  levelsAbove,
  nextLesson,
  returnQuestions,
  SURE_STEP,
  withoutHidden,
} from "./schedule.js";
import { type GrammarGroup, type GrammarTexts, lessonId, topicOf } from "./types.js";
import { canSee, contentState, exerciseHash, exerciseRef, hiddenExercises, marksInForce } from "./visibility.js";

export interface GrammarTrackDeps {
  studyContentRepository: StudyContentRepository;
  studyProgressRepository: StudyProgressRepository;
  momentumService: MomentumService;
}

/** Whose lesson it is, in which language, and which day it is there. */
export interface TrackLearner {
  userId: number;
  lang: string;
  uiLang: string;
  day: string;
  /** The admin and testers see what no native reader has confirmed yet. */
  seesUnread: boolean;
}

interface VisibleTopic extends StudyTopicRow {
  text: GrammarTexts;
}

async function visibleTopics(
  deps: GrammarTrackDeps,
  { lang, uiLang, seesUnread }: Omit<TrackLearner, "userId" | "day">,
) {
  const [rows, marks] = await Promise.all([
    deps.studyContentRepository.topics(lang, uiLang),
    deps.studyContentRepository.marks(lang),
  ]);
  const inForce = marksInForce(marks);
  const topics = rows.flatMap((row): VisibleTopic[] => {
    const text = row.texts[uiLang] ?? row.texts.en;
    return text && canSee(contentState(row, inForce), seesUnread) ? [{ ...row, text }] : [];
  });
  return { topics, marks: inForce, markList: marks };
}

/** Languages with something to learn for this person, out of those they study. */
export async function trackLanguages(
  deps: GrammarTrackDeps,
  learning: readonly string[],
  seesUnread: boolean,
): Promise<string[]> {
  const written = new Set(await deps.studyContentRepository.languages());
  const known = learning.filter((lang) => written.has(lang));
  if (seesUnread) return known;
  const open = await Promise.all(
    known.map(async (lang) => (await visibleTopics(deps, { lang, uiLang: "en", seesUnread })).topics.length > 0),
  );
  return known.filter((_, index) => open[index]);
}

export type TopicProgress = "new" | "begun" | "done" | "sure";

export interface TrackTopic {
  id: string;
  title: string;
  form: string;
  about: string;
  group: GrammarGroup;
  level: string;
  progress: TopicProgress;
  weak: boolean;
}

export interface TrackHome {
  /** `harder`: above the learner's level, with nothing nearer to it left. */
  next: { lessonId: string; title: string; about: string; part: number; mix: boolean; harder: boolean } | null;
  /** There is a test of the level, and nothing says yet where the learner stands. */
  offersLevelTest: boolean;
  /** Topics to come back to today, the weak ones first. */
  returns: { topicId: string; title: string }[];
  topics: TrackTopic[];
}

function progressOf(
  row: VisibleTopic,
  done: ReadonlySet<string>,
  begun: ReadonlySet<string>,
  state?: GrammarTopicState,
): TopicProgress {
  const ids = row.topic.lessons.map(({ n }) => lessonId(row.topic.id, n));
  if (ids.every((id) => done.has(id))) return state && state.step >= SURE_STEP ? "sure" : "done";
  return ids.some((id) => done.has(id) || begun.has(id)) ? "begun" : "new";
}

const idsWhere = (progress: readonly StudyProgress[], test: (item: StudyProgress) => boolean) =>
  new Set(progress.filter(test).map((item) => item.lessonId));

export async function trackHome(
  deps: GrammarTrackDeps & { placementRepository: Pick<PlacementRepository, "all"> },
  learner: TrackLearner,
): Promise<TrackHome> {
  const [{ topics }, progress, states, results] = await Promise.all([
    visibleTopics(deps, learner),
    deps.studyProgressRepository.list(learner.userId, learner.lang),
    deps.studyProgressRepository.topicStates(learner.userId, learner.lang),
    deps.placementRepository.all(learner.userId),
  ]);
  const { last } = placementOf(results, learner.lang);
  const level = grammarLevel(last);
  const byId = new Map(topics.map((row) => [row.topic.id, row]));
  const done = idsWhere(progress, ({ finishedDay }) => finishedDay !== null);
  const begun = idsWhere(progress, ({ part }) => part > 0);
  const next = nextLesson(
    topics.map(({ topic }) => topic),
    progress,
    learner.day,
    level,
  );
  const nextText = next && byId.get(next.topic.id)?.text;
  return {
    next:
      next && nextText
        ? {
            lessonId: next.id,
            title: nextText.title,
            about: nextText.about,
            part: progress.find((item) => item.lessonId === next.id)?.part ?? 0,
            mix: next.topic.kind === "mix",
            harder: level !== null && levelsAbove(next.topic.level, level) > 0,
          }
        : null,
    offersLevelTest: !last && hasPlacementTest(learner.lang),
    returns: dueTopics(states, learner.day).flatMap(({ topicId }) => {
      const row = byId.get(topicId);
      return row ? [{ topicId, title: row.text.title }] : [];
    }),
    topics: topics
      .filter(({ topic }) => topic.kind === "topic")
      .map((row) => {
        const state = states.find(({ topicId }) => topicId === row.topic.id);
        return {
          id: row.topic.id,
          title: row.text.title,
          form: row.topic.form,
          about: row.text.about,
          group: row.topic.group,
          level: row.topic.level,
          progress: progressOf(row, done, begun, state),
          weak: state?.weak ?? false,
        };
      }),
  };
}

const labelled = (forms: readonly string[][], labels: Record<string, string>): string[][] =>
  forms.map((row) => row.map((cell) => (cell.startsWith("@") ? (labels[cell.slice(1)] ?? "") : cell)));

/** An exercise as the page gets it: with the version the learner sees, which a complaint names. */
export type ShownExercise = Exercise & { hash: string };
const shown = (exercise: Exercise): ShownExercise => ({ ...exercise, hash: exerciseHash(exercise) });

function ruleOf({ topic, text, texts }: VisibleTopic, uiLang: string) {
  return {
    topicId: topic.id,
    title: text.title,
    form: topic.form,
    about: text.about,
    rule: text.rule,
    forms: labelled(topic.forms, text.labels),
    examples: topic.examples.map((example, index) => ({ text: example, meaning: text.examples[index] ?? "" })),
    ...(text.native ? { native: text.native } : {}),
    /** No translation into the learner's language yet: the page says that these words are English. */
    inEnglish: !texts[uiLang],
    sources: topic.sources.map(({ url, section }) => ({ url, section })),
  };
}
export type TrackRule = ReturnType<typeof ruleOf>;

/** One topic of the reference: open to everyone who has the track, whatever was learned before it. */
export async function trackTopic(deps: GrammarTrackDeps, learner: TrackLearner, topicId: string) {
  const { topics } = await visibleTopics(deps, learner);
  const row = topics.find(({ topic }) => topic.id === topicId && topic.kind === "topic");
  if (!row) return null;
  return {
    ...ruleOf(row, learner.uiLang),
    extra: Object.values(row.text.extra),
    reasons: row.topic.reasons.map((key) => row.text.reasons[key] ?? ""),
    lessonIds: row.topic.lessons.map(({ n }) => lessonId(row.topic.id, n)),
  };
}

function returnOf(row: VisibleTopic, state: GrammarTopicState, marks: Parameters<typeof hiddenExercises>[1]) {
  const hidden = hiddenExercises(row.topic, marks);
  const spare = row.topic.reserve.filter(({ id }) => !hidden.has(id));
  return {
    topicId: row.topic.id,
    title: row.text.title,
    step: state.step,
    dueOn: state.dueOn,
    choice: row.text.choice,
    labels: row.text.labels,
    reasons: row.text.reasons,
    exercises: returnQuestions(spare, state.step).map(shown),
  };
}
export type TrackReturn = ReturnType<typeof returnOf>;

/** Three questions on a topic that is due: asked for by its name, or the first in the queue. */
export async function trackReturn(
  deps: GrammarTrackDeps,
  learner: TrackLearner,
  topicId?: string,
): Promise<TrackReturn | null> {
  const [{ topics, marks }, states] = await Promise.all([
    visibleTopics(deps, learner),
    deps.studyProgressRepository.topicStates(learner.userId, learner.lang),
  ]);
  for (const state of dueTopics(states, learner.day)) {
    if (topicId && state.topicId !== topicId) continue;
    const row = topics.find(({ topic }) => topic.id === state.topicId);
    if (row) return returnOf(row, state, marks);
  }
  return null;
}

export async function trackLesson(deps: GrammarTrackDeps, learner: TrackLearner, id: string) {
  const { topics, marks } = await visibleTopics(deps, learner);
  const row = topics.find(({ topic }) => topic.id === topicOf(id));
  const lesson = row?.topic.lessons.find(({ n }) => lessonId(row.topic.id, n) === id);
  if (!row || !lesson) return null;
  const [progress, warmUp] = await Promise.all([
    deps.studyProgressRepository.list(learner.userId, learner.lang),
    trackReturn(deps, learner),
  ]);
  const mine = progress.find((item) => item.lessonId === id);
  const { topic, text } = row;
  const key = String(lesson.n);
  const first = topic.lessons[0]?.n === lesson.n;
  return {
    id,
    mix: topic.kind === "mix",
    ...ruleOf(row, learner.uiLang),
    /** A later lesson brings one addition instead of the whole rule. */
    rule: first ? text.rule : (text.extra[key] ?? text.rule),
    can: text.can,
    choice: text.choice,
    labels: text.labels,
    reasons: text.reasons,
    ...(lesson.notice
      ? {
          notice: {
            text: lesson.notice.text,
            questions: lesson.notice.questions.map((item) => ({ ...item, ask: text.notice[item.id] ?? "" })),
          },
        }
      : {}),
    exercises: withoutHidden(lesson.exercises, topic.reserve, hiddenExercises(topic, marks)).map(shown),
    own: { task: text.own[key] ?? "", samples: lesson.samples },
    /** The same topic is not asked for before it is taught again. */
    warmUp: warmUp && warmUp.topicId !== topic.id ? warmUp : null,
    part: mine?.finishedDay ? 0 : (mine?.part ?? 0),
    answers: mine?.finishedDay ? {} : (mine?.answers ?? {}),
  };
}
export type TrackLessonView = NonNullable<Awaited<ReturnType<typeof trackLesson>>>;

export interface LessonAnswers {
  lessonId: string;
  part: number;
  answers: Record<string, string>;
}

const FEWEST_TO_JUDGE = 20;

/** Takes down a question whose wrong answer is chosen more often than the right one. Said once: the admin may put it back. */
async function takeDownMisleading(
  deps: GrammarTrackDeps,
  topicId: string,
  exercise: Exercise,
  marks: readonly StudyMark[],
): Promise<void> {
  if (exercise.kind !== "choose") return;
  const ref = exerciseRef(topicId, exercise.id);
  const hash = exerciseHash(exercise);
  if (marks.some((mark) => mark.ref === ref && mark.hash === hash)) return;
  const counts = await deps.studyContentRepository.answerCounts(ref, hash);
  if (counts.reduce((sum, { count }) => sum + count, 0) < FEWEST_TO_JUDGE) return;
  const right = counts.find(({ answer }) => answer === exercise.answer)?.count ?? 0;
  if (counts.some(({ answer, count }) => answer !== exercise.answer && count > right)) {
    await deps.studyContentRepository.addMark({
      ref,
      hash,
      mark: "hidden",
      userId: null,
      note: "wrong answer chosen more often",
    });
  }
}

/** Keeps what was done. A lesson finished before stays finished; sent twice, it counts once. Null: no such lesson. */
export async function saveLesson(
  deps: GrammarTrackDeps,
  learner: TrackLearner & { plan: SubscriptionPlan },
  input: LessonAnswers,
): Promise<{ finished: boolean } | null> {
  const [{ topics, markList }, before] = await Promise.all([
    visibleTopics(deps, learner),
    deps.studyProgressRepository.list(learner.userId, learner.lang),
  ]);
  const row = topics.find(({ topic }) => topic.id === topicOf(input.lessonId));
  const lesson = row?.topic.lessons.find(({ n }) => lessonId(row.topic.id, n) === input.lessonId);
  if (!row || !lesson) return null;

  // Answers to exercises that are no longer there are left out: the lesson may have been corrected meanwhile.
  const known = new Map([...lesson.exercises, ...row.topic.reserve].map((item) => [item.id, item]));
  const answers = Object.fromEntries(Object.entries(input.answers).filter(([id]) => known.has(id)));
  const old = before.find((item) => item.lessonId === input.lessonId);
  const last = input.part >= LESSON_PARTS;
  const { finished } = await deps.studyProgressRepository.save(learner.userId, learner.lang, {
    lessonId: input.lessonId,
    part: Math.min(input.part, LESSON_PARTS),
    answers,
    hash: row.hash,
    plan: learner.plan,
    finishedDay: last ? learner.day : null,
  });

  const fresh = Object.entries(answers).filter(([id]) => old?.answers[id] === undefined);
  await deps.studyContentRepository.countAnswers(
    fresh.flatMap(([id, answer]) => {
      const exercise = known.get(id);
      return exercise ? [{ ref: exerciseRef(row.topic.id, id), hash: exerciseHash(exercise), answer }] : [];
    }),
  );
  for (const [id, answer] of fresh) {
    const exercise = known.get(id);
    if (exercise && grade(learner.lang, exercise, answer) === "other") {
      await takeDownMisleading(deps, row.topic.id, exercise, markList);
    }
  }

  await creditEffort(deps.momentumService, {
    userId: learner.userId,
    kind: "lesson",
    dedupeKey: (localDay) => `lesson:${learner.lang}:${input.lessonId}:${input.part}:${localDay}`,
  });
  if (finished && row.topic.kind === "topic") {
    const states = await deps.studyProgressRepository.topicStates(learner.userId, learner.lang);
    const state = states.find(({ topicId }) => topicId === row.topic.id) ?? null;
    // Another lesson of the topic starts the returns anew: there is more to hold now.
    await deps.studyProgressRepository.saveTopicState(
      learner.userId,
      learner.lang,
      { topicId: row.topic.id, ...firstReturn(learner.day) },
      state,
    );
  }
  return { finished };
}

/** `claimed`: exercises whose own answer the learner says also fits. It counts for them; the author reads the message. */
export async function saveReturn(
  deps: GrammarTrackDeps,
  learner: TrackLearner,
  input: {
    topicId: string;
    step: number;
    dueOn: string | null;
    answers: Record<string, string>;
    claimed: readonly string[];
  },
): Promise<{ sure: boolean } | null> {
  const { topics } = await visibleTopics(deps, learner);
  const row = topics.find(({ topic }) => topic.id === input.topicId);
  if (!row) return null;
  const answered = row.topic.reserve.filter(({ id }) => input.answers[id] !== undefined);
  if (answered.length === 0) return null;
  const misses = answered.filter(
    (item) => !input.claimed.includes(item.id) && grade(learner.lang, item, input.answers[item.id] ?? "") === "other",
  ).length;
  const next = afterReturn(input.step, misses, learner.day);
  const saved = await deps.studyProgressRepository.saveTopicState(
    learner.userId,
    learner.lang,
    { topicId: input.topicId, ...next },
    { step: input.step, dueOn: input.dueOn },
  );
  if (saved) {
    await creditEffort(deps.momentumService, {
      userId: learner.userId,
      kind: "lesson",
      dedupeKey: (localDay) => `return:${learner.lang}:${input.topicId}:${localDay}`,
    });
  }
  return { sure: next.step >= SURE_STEP };
}

const COMPLAINTS_TO_HIDE = 3;

/** After a complaint is stored: the third person against the same version takes the question down until somebody looks. */
export async function afterComplaint(
  deps: Pick<GrammarTrackDeps, "studyContentRepository">,
  content: { ref: string; hash: string },
  complainedSince: (since: Date | null) => Promise<number>,
): Promise<boolean> {
  const marks = await deps.studyContentRepository.marks(content.ref.slice(0, 2));
  const own = marks.filter(({ ref, hash }) => ref === content.ref && hash === content.hash);
  if (own.at(-1)?.mark === "hidden") return false;
  // Put back by the admin: only complaints after that count.
  const since = own.filter(({ mark }) => mark === "shown").at(-1)?.createdAt ?? null;
  if ((await complainedSince(since)) < COMPLAINTS_TO_HIDE) return false;
  await deps.studyContentRepository.addMark({ ...content, mark: "hidden", userId: null, note: "three complaints" });
  return true;
}
