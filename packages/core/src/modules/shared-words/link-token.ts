// A dot never comes up in base64url, so no plain invite looks like this. The login page tells by it what waits after the
// sign-in, and at two characters the address still fits Telegram's 64 for the sign-in through the bot.
const WORD_TOKEN = "w.";

export const newWordToken = (random: string): string => WORD_TOKEN + random;

/** Whether a friend's link brings a word, told by its token alone. */
export const isWordToken = (token: string): boolean => token.startsWith(WORD_TOKEN);
