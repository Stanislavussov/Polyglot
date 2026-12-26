import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { SELLER_LINE, SUPPORT_MAILBOX } from "./seller.js";

it("names the same seller in letters as on the website", () => {
  // The landing page builds alone, without this package, so it keeps a copy.
  const site = readFileSync(new URL("../../../../../apps/landing/src/links.ts", import.meta.url), "utf8");
  const field = (name: string) => new RegExp(`${name}: "([^"]+)"`).exec(site)?.[1];
  const phone = field("phone");
  expect(SELLER_LINE).toBe(
    `${field("name")}, ${field("address")}, IČO ${field("companyNumber")}${phone ? `, ${phone}` : ""}`,
  );
  expect(site).toContain(`"${SUPPORT_MAILBOX}"`);
});
