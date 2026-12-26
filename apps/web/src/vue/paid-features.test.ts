/**
 * Spec — one contract for every paid feature on the site.
 * 1. A feature's state is the server's; until it has answered, nothing looks locked.
 * 2. A locked feature's id is all the plans sheet needs.
 * 3. A refusal names its feature; any other failure, or a feature no plan sells, names none.
 * 4. What a state does is read from one table: open acts, locked wears the gem and hands over its id, off is not shown.
 * 5. A line of the plans is a yes, a no or a number; a link from the extension names its line by id.
 * 6. Every id has an icon of its own, so two features never look the same.
 * 8. A game or an activity put above Free is locked like any paid feature and joins the plans' table; one that every plan
 *    has does not. What is still being tried out is not shown before the server has answered.
 * 7. A lock kept on an old card gives way once the learner has the feature, never the other way round. Pressed before the
 *    page knew, the plans ask again who the learner is, and say so instead of showing plans that are not needed.
 */

import { type FeatureState, PAID_FEATURE_IDS } from "@polyglot/core/paid-features";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { ApiError } from "../lib/api-error";
import { lockedFeature } from "../lib/locked-feature";
import type { Me, PlanInfo, PlanOffer } from "../lib/types";
import { api } from "../platform/api";
import { me } from "./me";
import {
  closePlans,
  currentState,
  featureAccess,
  needsPlan,
  openedIn,
  openedMeanwhile,
  PAID_FEATURES,
  planGives,
  planRowIn,
  planRows,
  plansFor,
  showPlansFor,
  usePaidFeature,
} from "./paid-features";

afterEach(() => {
  me.value = null;
  closePlans();
});

describe("a lock that is out of date", () => {
  const planWith = (features: string[]) => ({ current: { features } }) as unknown as PlanInfo;

  it("gives way to what the learner has now", () => {
    expect(currentState("etymology", "locked")).toBe("locked");
    me.value = { access: { etymology: "ok", mentor: "locked", pronunciation: "off" } } as Me;
    expect(currentState("etymology", "locked")).toBe("ok");
    expect(currentState("mentor", "locked")).toBe("locked");
    expect(currentState("mentor", "ok")).toBe("ok");
    expect(currentState("pronunciation", "locked")).toBe("off");
  });

  it("is found out by asking the server again, once the plan has the feature", async () => {
    const asked = vi.spyOn(api, "me").mockResolvedValue({ access: { etymology: "ok" } } as Me);
    me.value = { access: { etymology: "locked" } } as Me;
    expect(await openedMeanwhile("etymology", planWith(["mentor"]))).toBe(false);
    expect(asked).not.toHaveBeenCalled();
    expect(await openedMeanwhile("etymology", planWith(["etymology"]))).toBe(true);
    expect(featureAccess("etymology")).toBe("ok");
  });

  it("leaves the plans on screen when the server could not be asked", async () => {
    vi.spyOn(api, "me").mockRejectedValue(new Error("offline"));
    me.value = { access: { etymology: "locked" } } as Me;
    expect(await openedMeanwhile("etymology", planWith(["etymology"]))).toBe(false);
  });
});

describe("a game or an activity moved in the admin panel", () => {
  const plan = (name: string, features: string[]) => ({ name, features, video: false }) as unknown as PlanOffer;
  const plans = [plan("free", ["feed"]), plan("plus", ["feed", "snake"]), plan("pro", ["feed", "snake"])];

  it("is a line of the plans only while they differ in it", () => {
    expect(planRows(plans)).toContain("snake");
    expect(planRows(plans)).not.toContain("feed");
    expect(planRows(plans)).not.toContain("lock");
    expect(plans.map((offer) => planGives(offer, "snake"))).toEqual([false, true, true]);
    expect(openedIn(plans[1]!, plans)).toEqual(["snake"]);
    expect(openedIn(plans[0]!, plans)).toEqual([]);
  });

  it("asks for a plan; videos ask by the plans' own line", () => {
    me.value = { access: { snake: "locked", videos: "locked", feed: "ok", mistakes: "off" } } as Me;
    expect([needsPlan("snake"), needsPlan("videos"), needsPlan("feed"), needsPlan("mistakes")]).toEqual([
      "snake",
      "video",
      null,
      null,
    ]);
  });

  it("is open before the server answers, but for what is still being tried out", () => {
    expect([featureAccess("snake"), featureAccess("lesson"), featureAccess("talk")]).toEqual(["ok", "off", "off"]);
  });
});

describe("paid features", () => {
  it("shows the server's state, and no lock before it is known", () => {
    expect(featureAccess("mentor")).toBe("ok");
    me.value = { access: { mentor: "locked", voiceInput: "off" } } as Me;
    expect(featureAccess("mentor")).toBe("locked");
    expect(featureAccess("voiceInput")).toBe("off");
  });

  it("opens the plans by the feature's id", () => {
    showPlansFor("pronunciation");
    expect(plansFor.value).toBe("pronunciation");
  });

  it("reads the refused feature from the answer", () => {
    expect(lockedFeature(new ApiError(403, { code: "feature_locked", feature: "etymology" }))).toBe("etymology");
    expect(lockedFeature(new ApiError(403, { code: "feature_locked", feature: "snake" }))).toBeNull();
    expect(lockedFeature(new ApiError(429, { code: "limit" }))).toBeNull();
    expect(lockedFeature(new Error("boom"))).toBeNull();
  });

  it("acts when open, hands its id over when locked, and is not shown when off", () => {
    const state = ref<FeatureState>("ok");
    const use = vi.fn();
    const onLocked = vi.fn();
    const { gate, nameOf, press } = usePaidFeature("voiceInput", () => state.value, onLocked);
    press(use);
    expect(use).toHaveBeenCalledTimes(1);
    expect(nameOf("Record")).toBe("Record");

    state.value = "locked";
    press(use);
    expect(use).toHaveBeenCalledTimes(1);
    expect(onLocked).toHaveBeenCalledWith("voiceInput");
    expect(gate.value).toMatchObject({ shown: true, gem: true });
    expect(nameOf("Record")).toContain("Record. ");

    state.value = "off";
    expect(gate.value.shown).toBe(false);
  });

  it("says which feature an entry of a list needs", () => {
    me.value = { access: { mentor: "locked", video: "ok" } } as Me;
    expect(needsPlan("mentor")).toBe("mentor");
    expect(needsPlan("video")).toBeNull();
    expect(needsPlan(undefined)).toBeNull();
  });

  it("finds the line a link from outside names, and nothing it does not know", () => {
    expect(planRowIn("?feature=etymology")).toBe("etymology");
    expect(planRowIn("?feature=extension")).toBe("extension");
    expect(planRowIn("?feature=toString")).toBeNull();
    expect(planRowIn("?charge=1")).toBeNull();
  });

  it("reads a plan's line as yes, no or a number", () => {
    const plus = {
      video: false,
      features: ["mentor"],
      translationLimit: null,
      extensionDaily: 150,
    } as unknown as PlanOffer;
    expect((["mentor", "video", "translations", "extension"] as const).map((id) => planGives(plus, id))).toEqual([
      true,
      false,
      null,
      150,
    ]);
  });

  it("gives every feature its own icon", () => {
    expect(new Set(PAID_FEATURE_IDS.map((id) => PAID_FEATURES[id].icon)).size).toBe(PAID_FEATURE_IDS.length);
  });
});
