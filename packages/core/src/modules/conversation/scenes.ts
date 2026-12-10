/**
 * Everyday situations a learner can pick before a call. The id is what a session stores as its
 * topic, so the history can name it in the reader's own language; the brief is what the tutor
 * plays. A topic that is not a scene id is a free topic, as typed.
 */
export const CONVERSATION_SCENES = {
  smallTalk:
    "Small talk with someone the learner has just met at a party or at work: the weekend, hobbies, where they are from. Keep it light and friendly.",
  interview:
    "A job interview. You are a friendly interviewer and the learner is the candidate. Ask typical interview questions one at a time: about themselves, their experience, strengths, a difficult situation they handled, why they want this job. React to each answer like a real interviewer.",
  travel:
    "Travelling. Play the person the learner meets on a trip: a check-in agent at the airport, a hotel receptionist, a passer-by they ask for directions. Move from one situation to the next when one is done.",
  cafe: "At a café or restaurant. You are the waiter: greet the learner, take the order, answer questions about the menu, handle a change to the order and the bill.",
  doctor:
    "At the doctor's. You are a calm doctor: ask how the learner feels, about their symptoms and since when, then give simple advice.",
  work: "At work. You are a friendly colleague: talk about what the learner is working on, plans for the week, and a small problem to solve together.",
} as const;

export type ConversationScene = keyof typeof CONVERSATION_SCENES;

export function isConversationScene(topic: string | null): topic is ConversationScene {
  return topic !== null && Object.hasOwn(CONVERSATION_SCENES, topic);
}
