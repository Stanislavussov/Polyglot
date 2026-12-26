import type { Meme } from "@polyglot/core/meme-talk";

/** Each takes a few sentences: more than three in a row is homework. */
const PER_ROUND = 3;

export type Random = () => number;

function shuffled<T>(items: readonly T[], random: Random): T[] {
  return items
    .map((item) => ({ item, at: random() }))
    .sort((a, b) => a.at - b.at)
    .map(({ item }) => item);
}

/** New ones at random, the famous before the rest, then those seen longest ago. `seen`: ids, the latest last. */
export function dealMemes(all: readonly Meme[], seen: readonly string[], random: Random): readonly Meme[] {
  const fresh = shuffled(
    all.filter(({ id }) => !seen.includes(id)),
    random,
  );
  const old = seen.flatMap((id) => all.find((meme) => meme.id === id) ?? []);
  return [...fresh.filter(({ famous }) => famous), ...fresh.filter(({ famous }) => !famous), ...old].slice(
    0,
    PER_ROUND,
  );
}
