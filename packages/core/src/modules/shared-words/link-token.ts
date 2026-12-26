// A dot never comes up in base64url, so no plain invite looks like these. The login page tells by them what waits after the
// sign-in, and at two characters the address still fits Telegram's 64 for the sign-in through the bot.
const WORD_TOKEN = "w.";
const CLIMB_TOKEN = "c.";

export const newWordToken = (random: string): string => WORD_TOKEN + random;

/** Whether a friend's link brings a word, told by its token alone. */
export const isWordToken = (token: string): boolean => token.startsWith(WORD_TOKEN);

/** The learner's own invite, taken as a call to climb together: one link to keep and to close. */
export const climbToken = (invite: string): string => CLIMB_TOKEN + invite;

export const isClimbToken = (token: string): boolean => token.startsWith(CLIMB_TOKEN);

export const inviteOf = (token: string): string => (isClimbToken(token) ? token.slice(CLIMB_TOKEN.length) : token);
