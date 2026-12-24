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

  it("lets the Telegram sign-in script load", () => {
    expect(directive(policy, "script-src")).toEqual(expect.arrayContaining(["https://telegram.org", "'sha256-abc'"]));
  });

  it("lets a video's preview and its channel's picture load", () => {
    expect(directive(policy, "img-src")).toEqual(
      expect.arrayContaining(["https://i.ytimg.com", "https://yt3.ggpht.com", "https://yt3.googleusercontent.com"]),
    );
  });

  it("never allows eval, which the embedded Telegram widget would need", () => {
    expect(directive(policy, "script-src")).not.toContain("'unsafe-eval'");
  });
});
