/**
 * Spec — the plans' table over a page.
 * 1. A feature pressed as locked, but bought meanwhile, opens: the learner is asked for again and the table does not stay.
 * 2. While the plan does not have it, or the server cannot be asked, the plans are shown.
 * 3. What was pressed is the first line, and those who sell it are named.
 */
import { describe, expect, it, vi } from "vitest";
import type { Me, PlanInfo, PlanOffer } from "../lib/types";
import { createPlanTable, rowsOf, sellersOf } from "./plan";

const offer = (label: string, features: string[]) => ({ name: label, label, features, video: false }) as PlanOffer;
const plans = [offer("Free", ["etymology"]), offer("Plus", ["etymology", "mentor"])];

function open({ features, access }: { features: string[]; access: string }) {
  const refresh = vi.fn(async () => null);
  const close = vi.fn();
  const table = createPlanTable({
    api: { plan: async () => ({ current: { features }, plans }) as unknown as PlanInfo },
    learner: { get: () => ({ me: { access: { mentor: access } } as Me }), refresh },
    offers: { close },
    toasts: { done: () => undefined },
    language: { t: (key) => key },
  });
  return { table, refresh, close };
}

describe("the plans over a page", () => {
  it("does not stay for a feature that is open by now", async () => {
    const { table, refresh, close } = open({ features: ["mentor"], access: "ok" });
    await table.show("mentor");
    expect(refresh).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
    expect(table.get().info).toBeNull();
  });

  it("shows the plans while the feature is not in the learner's own, and asks nobody", async () => {
    const { table, refresh, close } = open({ features: [], access: "locked" });
    await table.show("mentor");
    expect(refresh).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(rowsOf(table.get())[0]).toBe("mentor");
    expect(sellersOf(table.get())).toBe("Plus");
  });

  it("shows them too when the server could not be asked again", async () => {
    const { table, close } = open({ features: ["mentor"], access: "locked" });
    await table.show("mentor");
    expect(close).not.toHaveBeenCalled();
    expect(table.get().info).not.toBeNull();
  });
});
