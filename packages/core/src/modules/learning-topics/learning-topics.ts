/**
 * What the learner wants to be able to talk about: some of these, or their own words. The learner's words reach
 * the model, so they are kept short and on one line here, and are named as data in every prompt.
 */

/** Id → what it covers, for the model. The id is stored with a learner and is a part of a message key. */
export const LEARNING_TOPICS = {
  everyday: "everyday life: home, shopping, errands, small talk with neighbours",
  work: "office work: meetings, emails, tasks, colleagues and clients",
  interview: "a job interview: talking about one's experience, strengths, results and plans, and the questions asked",
  it: "IT and software: code, products, teamwork, releases, outages",
  business: "business and money: sales, contracts, investment, personal finance",
  study: "studying at a school or university: lectures, exams, essays, seminars",
  biology: "biology and nature: living things, the body, genetics, ecology, the lab",
  medicine: "medicine and health: symptoms, treatment, talking to a doctor or a patient",
  travel: "travel: transport, hotels, sights, sorting out problems on the way",
  moving: "moving to another country: papers, renting a home, offices, settling in",
  movies: "films, series and books: plots, characters, opinions",
  sport: "sport and fitness: training, matches, injuries, results",
} as const;

export type LearningTopicId = keyof typeof LEARNING_TOPICS;

export const LEARNING_TOPIC_IDS = Object.keys(LEARNING_TOPICS) as LearningTopicId[];

export const MAX_LEARNING_TOPICS = 5;
export const MAX_TOPIC_CHARS = 40;

export function isLearningTopicId(topic: string): topic is LearningTopicId {
  return Object.hasOwn(LEARNING_TOPICS, topic);
}

/** One line of plain words: nothing a prompt could take for its own markup. */
export function cleanTopic(topic: string): string {
  return Array.from(topic.replace(/[\p{C}\p{Z}"“”«»`<>{}[\]\\]+/gu, " ").trim())
    .slice(0, MAX_TOPIC_CHARS)
    .join("")
    .trim();
}

export function cleanTopics(topics: readonly string[]): string[] {
  const kept = new Map<string, string>();
  for (const topic of topics.map(cleanTopic)) {
    const key = topic.toLowerCase();
    if (topic && !kept.has(key)) kept.set(key, isLearningTopicId(key) ? key : topic);
  }
  return [...kept.values()].slice(0, MAX_LEARNING_TOPICS);
}

/** They belong to the Ascent: whoever studies freely has no page to change them on, so nothing follows them. */
export function topicsInUse(
  settings: { learnsByPath?: boolean | null; learningTopics?: readonly string[] | null } | null,
): readonly string[] {
  return settings?.learnsByPath === false ? [] : (settings?.learningTopics ?? []);
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The topics take turns by the learner's own day (`YYYY-MM-DD`). */
export function topicOfDay(topics: readonly string[], day: string): string | null {
  return topics[Math.floor(Date.parse(day) / DAY_MS) % topics.length] ?? null;
}

export function topicBrief(topic: string): string {
  return isLearningTopicId(topic) ? LEARNING_TOPICS[topic] : `"${cleanTopic(topic)}"`;
}
