import type { PlayedGameWord, WordReviewRepository } from "../../ports/word-review.repository.js";

/** One memory for all word games: a word built in the snake is no news to the monster either. */
const WORD_GAMES = ["snake", "feed", "explain"];
/** Every ready-made word of a level several times over; what was played before that may come as new. */
const REMEMBERED = 1000;

export function playedBefore(
  reviews: Pick<WordReviewRepository, "findPlayedWords">,
  userId: number,
): Promise<PlayedGameWord[]> {
  return reviews.findPlayedWords(userId, WORD_GAMES, REMEMBERED);
}
