/**
 * Everyday topics a learner can pick before a call, in the order they are offered. The id is
 * what a session stores as its topic, so the history can name it in the reader's own language;
 * the brief steers the tutor. A topic that is not an id here is a free topic, as typed.
 *
 * Topics are about the learner's own life rather than phrasebook role-play (ordering in a café),
 * because the talk is practice for the conversations they actually have.
 */
export const CONVERSATION_SCENES = {
  smallTalk:
    "Small talk with someone the learner has just met at a party or at work: the weekend, hobbies, where they are from. Keep it light and friendly.",
  myDay:
    "How the learner's day went: what they did, what was good or annoying, how they feel now. React like a friend who is genuinely interested.",
  plans: "The learner's plans: the coming weekend, a holiday, goals for this year. Ask what, when, with whom and why.",
  work: "The learner's work or studies: what they do, a typical day, the people around them, what they like and what they would change.",
  interview:
    "A job interview. You are a friendly interviewer and the learner is the candidate. Ask typical interview questions one at a time: about themselves, their experience, strengths, a difficult situation they handled, why they want this job. React to each answer like a real interviewer.",
  travel:
    "Travel: trips the learner has taken and ones they dream of. Where they went, what they saw, what went wrong, what they would recommend.",
  movies: "Films and series: what the learner has watched lately, their favourites, what they would recommend and why.",
} as const;

export type ConversationScene = keyof typeof CONVERSATION_SCENES;

export function isConversationScene(topic: string | null): topic is ConversationScene {
  return topic !== null && Object.hasOwn(CONVERSATION_SCENES, topic);
}
