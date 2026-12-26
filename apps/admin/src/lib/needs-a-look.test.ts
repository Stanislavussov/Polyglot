/**
 * Spec — "Needs a look" on the overview.
 * 1. Open reports, unsent release notes and a key that ends each give one line that leads to their page.
 * 2. What is in order gives no line.
 */
import { describe, expect, it } from "vitest";
import type { OpenRouterKeyInfo, OpenRouterKeyStatus } from "./api";
import { keyLook, notesLook, reportsLook } from "./needs-a-look";

const key = (status: OpenRouterKeyStatus, daysRemaining: number | null = null): OpenRouterKeyInfo => ({
  configured: status !== "not_configured",
  label: null,
  expiresAt: null,
  status,
  daysRemaining,
});

describe("what needs a look", () => {
  it("counts what is waiting", () => {
    expect(reportsLook(1)).toMatchObject({ text: "1 report is still open", href: "/reported-issues" });
    expect(reportsLook(3)?.text).toBe("3 reports are still open");
    expect(notesLook(2)).toMatchObject({ text: "2 release notes are waiting to be sent", href: "/release-notes" });
  });

  it.each([
    [key("expired"), "The OpenRouter key has expired"],
    [key("expiring_soon", 1), "The OpenRouter key ends in 1 day"],
    [key("expiring_soon", 12), "The OpenRouter key ends in 12 days"],
    [key("not_configured"), "The panel has no OpenRouter key, so it cannot watch its end date"],
  ])("speaks of the key: %#", (info, text) => {
    expect(keyLook(info)?.text).toBe(text);
  });

  it("is silent when all is well", () => {
    expect([reportsLook(0), notesLook(0), keyLook(key("active", 90)), keyLook(key("unknown"))]).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });
});
