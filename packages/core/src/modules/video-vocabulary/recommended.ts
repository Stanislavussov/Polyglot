type Likes = ReadonlyMap<string, number>;

/** The most liked first; what nobody likes keeps its order after them. */
export function byLikes<T>(items: readonly T[], likes: Likes, idOf: (item: T) => string | null): T[] {
  const count = (item: T) => likes.get(idOf(item) ?? "") ?? 0;
  return [...items].sort((a, b) => count(b) - count(a));
}

/**
 * The channels learners recommend: added by one of them, or of ours and liked by at least one. A channel stands in one
 * place only, so the rest are the groups without them.
 */
export function recommendedChannels<C extends { channelId: string }, G extends { creators: readonly C[] }>(
  added: readonly C[],
  groups: readonly G[],
  likes: Likes,
): { recommended: C[]; rest: (Omit<G, "creators"> & { creators: C[] })[] } {
  const liked = groups.flatMap(({ creators }) => creators.filter(({ channelId }) => likes.has(channelId)));
  const recommended = [...new Map([...added, ...liked].map((channel) => [channel.channelId, channel])).values()];
  const taken = new Set(recommended.map(({ channelId }) => channelId));
  return {
    recommended: byLikes(recommended, likes, ({ channelId }) => channelId),
    rest: groups
      .map((group) => ({ ...group, creators: group.creators.filter(({ channelId }) => !taken.has(channelId)) }))
      .filter(({ creators }) => creators.length > 0),
  };
}
