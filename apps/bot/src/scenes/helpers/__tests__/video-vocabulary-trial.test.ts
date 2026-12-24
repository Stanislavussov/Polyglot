/**
 * The one free onboarding video (Task 72, narrowed in Task 84).
 *
 * A run started from the starter-video suggestions can bypass the plan's video
 * allowance and be recorded as a trial; trial rows are excluded from both usage
 * counts, and each user gets exactly one. Since Task 79 the free plan has **no**
 * video allowance at all (`videoWindow: "none"`), which makes this giveaway the
 * only video a free user ever sees — so the exemption is what the whole
 * suggestions screen rests on. The allowance-path cases therefore describe a plan
 * that HAS an allowance, which free no longer does.
 *
 * Task 84 added the one condition: the giveaway is spent only when the plan
 * cannot pay for the video itself. A user inside their reverse trial is on Plus,
 * and burning their single lifetime video there would empty the suggestions
 * screen they meet the week after it expires.
 */
import type { PlanLimitConfig, ServiceContainer } from "@polyglot/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createServicesStub, createSettingsStub, DEFAULT_PLAN_LIMIT } from "../../../test-helpers/services-stub.js";
import type { BotContext } from "../../../types.js";

const { fetchMetadata } = vi.hoisted(() => ({ fetchMetadata: vi.fn() }));
vi.mock("@polyglot/adapter-youtube", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@polyglot/adapter-youtube")>()),
  fetchMetadata,
}));

const { handleVideoVocabularyUrl } = await import("../video-vocabulary.helper.js");

const URL = "https://youtu.be/aaaaaaaaaaa";

function createCtx(
  opts: { plan?: string; lifetimeUsed?: number; trialUsed?: boolean; planLimit?: Partial<PlanLimitConfig> } = {},
) {
  const videoVocabularyRepository = {
    expireStaleProcesses: vi.fn().mockResolvedValue(0),
    findProcessByUserAndVideo: vi.fn().mockResolvedValue(null),
    getLifetimeUsageCount: vi.fn().mockResolvedValue(opts.lifetimeUsed ?? 0),
    getMonthlyUsageCount: vi.fn().mockResolvedValue(0),
    hasCompletedTrial: vi.fn().mockResolvedValue(opts.trialUsed ?? false),
    createProcess: vi.fn().mockResolvedValue({ id: 99 }),
    updateProcessStatus: vi.fn().mockResolvedValue(undefined),
    findCachedTranscript: vi.fn().mockResolvedValue(null),
  };

  const ctx = {
    user: { id: 1, audienceGroup: "product", subscriptionPlan: opts.plan ?? "free" },
    chat: { id: 1 },
    session: {},
    api: { editMessageText: vi.fn().mockResolvedValue(true) },
    reply: vi.fn().mockResolvedValue({ message_id: 1 }),
    services: createServicesStub({
      userRepository: {
        getSettings: vi.fn().mockResolvedValue({ interfaceLang: "en", nativeLang: "en", learningLangs: ["de"] }),
      } as unknown as ServiceContainer["userRepository"],
      videoVocabularyRepository: videoVocabularyRepository as unknown as ServiceContainer["videoVocabularyRepository"],
      ...(opts.planLimit
        ? {
            settings: {
              ...createSettingsStub(),
              getPlanLimit: vi.fn().mockResolvedValue({ ...DEFAULT_PLAN_LIMIT, ...opts.planLimit }),
            },
          }
        : {}),
    }),
  } as unknown as BotContext;

  return { ctx, videoVocabularyRepository };
}

beforeEach(() => {
  vi.clearAllMocks();
  fetchMetadata.mockResolvedValue({ title: "Straßeninterview", channel: "@easygerman", durationSeconds: 600 });
});

describe("onboarding starter video — allowance exemption", () => {
  it("records a suggestion-started run as a trial and never reads the allowance", async () => {
    const { ctx, videoVocabularyRepository } = createCtx();

    await handleVideoVocabularyUrl(ctx, URL, { fromOnboarding: true });

    expect(videoVocabularyRepository.createProcess).toHaveBeenCalledWith(expect.objectContaining({ isTrial: true }));
    expect(videoVocabularyRepository.getLifetimeUsageCount).not.toHaveBeenCalled();
  });

  it("keeps the giveaway unspent while the plan has an allowance of its own", async () => {
    // A user inside the reverse trial: Plus pays for the starter video, so the
    // single lifetime giveaway must survive the downgrade that follows.
    const { ctx, videoVocabularyRepository } = createCtx({
      plan: "plus",
      planLimit: { name: "plus", videoLimit: 20, videoWindow: "monthly" },
    });

    await handleVideoVocabularyUrl(ctx, URL, { fromOnboarding: true });

    expect(videoVocabularyRepository.hasCompletedTrial).not.toHaveBeenCalled();
    expect(videoVocabularyRepository.getMonthlyUsageCount).toHaveBeenCalled();
    expect(videoVocabularyRepository.createProcess).toHaveBeenCalledWith(expect.objectContaining({ isTrial: false }));
  });

  it("runs the starter video even when the lifetime allowance is already exhausted", async () => {
    // The whole point: a brand-new user must be able to try it, and an exhausted
    // allowance must not be what greets them on the onboarding screen.
    const { ctx, videoVocabularyRepository } = createCtx({ lifetimeUsed: 3 });

    await handleVideoVocabularyUrl(ctx, URL, { fromOnboarding: true });

    expect(videoVocabularyRepository.createProcess).toHaveBeenCalledWith(expect.objectContaining({ isTrial: true }));
  });

  it("gives the giveaway only once — a second suggestion falls back to the allowance", async () => {
    const { ctx, videoVocabularyRepository } = createCtx({
      trialUsed: true,
      planLimit: { name: "plus", videoLimit: 3, videoWindow: "lifetime" },
    });

    await handleVideoVocabularyUrl(ctx, URL, { fromOnboarding: true });

    expect(videoVocabularyRepository.getLifetimeUsageCount).toHaveBeenCalled();
    expect(videoVocabularyRepository.createProcess).toHaveBeenCalledWith(expect.objectContaining({ isTrial: false }));
  });

  it("refuses a starter video on free once the giveaway is spent", async () => {
    // The state a user is in after their reverse trial if the trial had burned
    // the giveaway — which is why it no longer does.
    const { ctx, videoVocabularyRepository } = createCtx({ trialUsed: true });

    await handleVideoVocabularyUrl(ctx, URL, { fromOnboarding: true });

    expect(videoVocabularyRepository.createProcess).not.toHaveBeenCalled();
  });

  it("blocks a second suggestion once the allowance is also gone", async () => {
    const { ctx, videoVocabularyRepository } = createCtx({
      trialUsed: true,
      lifetimeUsed: 3,
      planLimit: { name: "plus", videoLimit: 3, videoWindow: "lifetime" },
    });

    await handleVideoVocabularyUrl(ctx, URL, { fromOnboarding: true });

    expect(videoVocabularyRepository.createProcess).not.toHaveBeenCalled();
  });

  it("refuses a pasted link on the free plan and offers the upgrade instead", async () => {
    // Free has `videoWindow: "none"` since Task 79 — video is a paid feature, and
    // the refusal has to carry the way out rather than being a dead end.
    const { ctx, videoVocabularyRepository } = createCtx();

    await handleVideoVocabularyUrl(ctx, URL);

    expect(videoVocabularyRepository.createProcess).not.toHaveBeenCalled();
    expect(fetchMetadata).not.toHaveBeenCalled();
    const replyMarkup = vi.mocked(ctx.reply).mock.calls.at(-1)?.[1]?.reply_markup as
      | { inline_keyboard?: Array<Array<{ callback_data?: string }>> }
      | undefined;
    expect(replyMarkup?.inline_keyboard?.flat().map((button) => button.callback_data)).toContain("plan:upgrade");
  });

  it("leaves a pasted link on the normal allowance path", async () => {
    const { ctx, videoVocabularyRepository } = createCtx({
      planLimit: { name: "plus", videoLimit: 3, videoWindow: "lifetime" },
    });

    await handleVideoVocabularyUrl(ctx, URL);

    expect(videoVocabularyRepository.hasCompletedTrial).not.toHaveBeenCalled();
    expect(videoVocabularyRepository.getLifetimeUsageCount).toHaveBeenCalled();
    expect(videoVocabularyRepository.createProcess).toHaveBeenCalledWith(expect.objectContaining({ isTrial: false }));
  });
});
