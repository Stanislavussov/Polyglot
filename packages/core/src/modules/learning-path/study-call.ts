import type { UserLanguageSettings } from "../../ports/user.repository.js";
import { currentSkill } from "./current-skill.js";
import type { PathTask } from "./learning-path.js";
import { type LearningPathDeps, learningPlans } from "./learning-path.service.js";

/** What a reminder to study says: the language, and what the day still asks for. */
export interface StudyCall {
  lang: string;
  tasks: PathTask[];
  /** The scene of the day; null when the day has none left. */
  scene: string | null;
}

/** For whoever is on the Path and has not finished today; null: there is nothing to call them to. `ascent`: without it only a short route calls. */
export async function studyCall(
  deps: LearningPathDeps,
  userId: number,
  settings: Pick<UserLanguageSettings, "timezone" | "interfaceLang" | "learningLangs" | "learnsByPath">,
  { scenes, ascent = true, now }: { scenes: boolean; ascent?: boolean; now: Date },
): Promise<StudyCall | null> {
  if (settings.learnsByPath === false) return null;
  const states = await deps.learningPathRepository.list(userId);
  // Whoever took the Path up before there was a choice was never asked: having set out is their answer.
  const setOut = states
    .filter(({ startedOn }) => startedOn !== null)
    .sort((a, b) => (a.startedOn! < b.startedOn! ? 1 : -1));
  if (!settings.learnsByPath && setOut.length === 0) return null;
  const { timezone, interfaceLang, learningLangs } = settings;
  const plans = await learningPlans(deps, userId, { timezone, interfaceLang, scenes, now });
  // The language studied last, else the first of theirs with a plan.
  const lang = [...setOut.map((state) => state.lang), ...learningLangs].find(
    (code) => learningLangs.includes(code) && (ascent ? plans.has(code) : plans.get(code)?.short),
  );
  const plan = lang && plans.get(lang);
  // A short route walked to its end asks for nothing more until the learner says what comes next.
  if (!plan || plan.short?.over) return null;
  const tasks = plan.tasks.filter(({ done }) => !done);
  if (tasks.length === 0) return null;
  const scene = tasks.some(({ id }) => id === "practice") ? (currentSkill(plan)?.title ?? null) : null;
  return { lang, tasks, scene };
}
