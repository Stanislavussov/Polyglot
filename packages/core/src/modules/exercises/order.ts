/** A stable number for a text: the same exercise is mixed the same way on every device, and never by chance. */
export function hashText(text: string): string {
  // cyrb53: enough to tell versions of a lesson apart, and it runs in the browser too.
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36).padStart(11, "0");
}

/** Object keys sorted: a hash must not change because a database returned the same JSON in another order. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value).filter(([, item]) => item !== undefined);
    return `{${entries
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export const contentHash = (value: unknown): string => hashText(canonical(value));

/** Mixed by the seed; never the order it came in when there are two or more different things. */
export function mixed<T>(items: readonly T[], seed: string): T[] {
  const keyed = items.map((item, index) => ({ item, index, key: hashText(`${seed}:${index}`) }));
  keyed.sort((a, b) => (a.key < b.key ? -1 : 1));
  if (keyed.length > 1 && keyed.every(({ index }, place) => index === place)) keyed.push(...keyed.splice(0, 1));
  return keyed.map(({ item }) => item);
}
