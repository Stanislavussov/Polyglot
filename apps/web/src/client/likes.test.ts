/**
 * Spec — a like shows at once, before the server answers; a refused one is taken back and said; a quick like and its
 * undoing reach the server in the order they were given.
 */
import { describe, expect, it, vi } from "vitest";
import { clientOf } from "../../test/client-of";

function visit(likeVideo: (id: string, liked: boolean) => Promise<void> = async () => undefined) {
  const client = clientOf({ learnApi: { likeVideo } });
  return { likes: client.likes, toasts: client.toasts };
}

describe("likes", () => {
  it("shows the like before it is kept", async () => {
    const { likes } = visit();
    const sent = likes.toggle("a", false);
    expect(likes.isLiked("a", false)).toBe(true);
    await sent;
    expect(likes.isLiked("a", false)).toBe(true);
  });

  it("takes a refused change back and says so", async () => {
    vi.useFakeTimers();
    const { likes, toasts } = visit(() => Promise.reject(new Error("offline")));
    await likes.toggle("b", true);
    expect(likes.isLiked("b", true)).toBe(true);
    expect(toasts.get()).toEqual({ message: "web.learn.videos.like.failed", failed: true });
    vi.useRealTimers();
  });

  it("sends quick changes in order", async () => {
    const order: boolean[] = [];
    const { likes } = visit(async (_id, liked) => {
      if (liked) await new Promise((resolve) => setTimeout(resolve, 5));
      order.push(liked);
    });
    await Promise.all([likes.toggle("c", false), likes.toggle("c", false)]);
    expect(order).toEqual([true, false]);
    expect(likes.isLiked("c", false)).toBe(false);
  });
});
