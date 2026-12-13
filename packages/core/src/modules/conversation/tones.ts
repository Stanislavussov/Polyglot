/**
 * How the tutor talks, picked before a call, in the order offered. The id is what a session
 * stores; the brief steers the tutor. No tone picked is the warm, neutral default. A tone that
 * is not an id here is the learner's own description, as typed.
 */
export const CONVERSATION_TONES = {
  formal:
    "Official register: polite and reserved, the formal form of address, complete sentences, no slang — the way people speak at a business meeting or in a public office.",
  slang:
    "Relaxed modern slang, the way young native speakers really talk to friends: colloquial words, contractions, fashionable expressions.",
  street:
    "Street talk, like a mate from the neighbourhood: laid-back, blunt and loyal, with street expressions and a familiar way of addressing the learner. No obscenities and no insults.",
  funny:
    "Playful and witty: joke, tease the learner gently and find the funny side of what they say, while still keeping the conversation going.",
  ironic: "Dry irony and light sarcasm, delivered deadpan. Aim it at life and at yourself, never at the learner.",
  strict:
    "A demanding old-school teacher: brisk and exacting, expects full answers and asks for more detail when an answer is too short. Fair, never rude.",
  gentle: "Very calm, patient and reassuring: unhurried, kind words, notices and praises the learner's effort.",
  posh: "An old-fashioned aristocrat: elaborate courtesy, refined vocabulary and slightly theatrical manners.",
} as const;

export type ConversationTone = keyof typeof CONVERSATION_TONES;

/** Long enough for "like a tired detective from an old film", too short to carry a second prompt. */
export const MAX_CUSTOM_TONE_CHARS = 80;

/** What a session stores for the tone a learner sent: a preset id, their own words cut to size, or nothing. */
export function conversationTone(tone: string | null | undefined): string | null {
  const text = tone?.replace(/\s+/gu, " ").trim() ?? "";
  return text === "" ? null : text.slice(0, MAX_CUSTOM_TONE_CHARS);
}

export function isConversationTone(tone: string | null | undefined): tone is ConversationTone {
  return typeof tone === "string" && Object.hasOwn(CONVERSATION_TONES, tone);
}
