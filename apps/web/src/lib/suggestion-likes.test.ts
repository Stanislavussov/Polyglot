/**
 * Spec — a like shows at once, before the server answers; a refused one is taken back and said; a quick like and its
 * undoing reach the server in the order they were given.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { learnApi } from "../platform/learn-api";
import { toastFailure } from "../vue/toast";
import { isLiked, toggleLike } from "./suggestion-likes";

vi.mock("../platform/learn-api", () => ({ learnApi: { likeVideo: vi.fn() } }));
vi.mock("../vue/toast", () => ({ toastFailure: vi.fn() }));
vi.mock("../vue/i18n", () => ({ t: (key: string) => key }));

beforeEach(() => {
  vi.mocked(learnApi.likeVideo).mockReset();
  vi.mocked(toastFailure).mockReset();
});

describe("suggestion likes", () => {
  it("shows the like before it is kept", async () => {
    vi.mocked(learnApi.likeVideo).mockResolvedValue(undefined);
    const sent = toggleLike("a", false);
    expect(isLiked("a", false)).toBe(true);
    await sent;
    expect(isLiked("a", false)).toBe(true);
  });

  it("takes a refused change back and says so", async () => {
    vi.mocked(learnApi.likeVideo).mockRejectedValue(new Error("offline"));
    await toggleLike("b", true);
    expect(isLiked("b", true)).toBe(true);
    expect(toastFailure).toHaveBeenCalledOnce();
  });

  it("sends quick changes in order", async () => {
    const order: boolean[] = [];
    vi.mocked(learnApi.likeVideo).mockImplementation(async (_id, liked) => {
      if (liked) await new Promise((resolve) => setTimeout(resolve, 5));
      order.push(liked);
    });
    await Promise.all([toggleLike("c", false), toggleLike("c", false)]);
    expect(order).toEqual([true, false]);
    expect(isLiked("c", false)).toBe(false);
  });
});
