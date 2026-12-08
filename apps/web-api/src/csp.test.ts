import { describe, expect, it } from "vitest";
import { contentSecurityPolicy } from "./csp.js";

function directive(policy: string, name: string): string[] {
  const found = policy.split("; ").find((part) => part.startsWith(`${name} `));
  return found?.split(" ").slice(1) ?? [];
}

describe("contentSecurityPolicy", () => {
  const policy = contentSecurityPolicy(["'sha256-abc'"]);

  it("lets Telegram's widget fetch the finished login after its popup closes", () => {
    expect(directive(policy, "connect-src")).toContain("https://oauth.telegram.org");
  });

  it("lets the Telegram and Google sign-in scripts load", () => {
    expect(directive(policy, "script-src")).toEqual(
      expect.arrayContaining(["https://telegram.org", "https://accounts.google.com/gsi/client", "'sha256-abc'"]),
    );
  });

  it("never allows eval, which the embedded Telegram widget would need", () => {
    expect(directive(policy, "script-src")).not.toContain("'unsafe-eval'");
  });
});
