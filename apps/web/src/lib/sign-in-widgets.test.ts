import { describe, expect, it } from "vitest";
import { providerButtonWidth, readTelegramRedirect } from "./sign-in-widgets";

const user = { id: 42, first_name: "Ann", username: "ann", auth_date: 1_700_000_000, hash: "a".repeat(64) };

function base64url(value: unknown): string {
  return Buffer.from(JSON.stringify(value))
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

describe("readTelegramRedirect", () => {
  it("reads the login Telegram puts in the address when its window returns to our page", () => {
    expect(readTelegramRedirect(`#tgAuthResult=${base64url(user)}`)).toEqual(user);
  });

  it("reads a name written outside the Latin alphabet", () => {
    const cyrillic = { ...user, first_name: "Аня" };
    expect(readTelegramRedirect(`#tgAuthResult=${base64url(cyrillic)}`)).toEqual(cyrillic);
  });

  it("ignores an address without a Telegram login", () => {
    expect(readTelegramRedirect("")).toBeNull();
    expect(readTelegramRedirect("#settings")).toBeNull();
  });

  it("ignores a broken or incomplete login instead of throwing", () => {
    expect(readTelegramRedirect("#tgAuthResult=%%%")).toBeNull();
    expect(readTelegramRedirect(`#tgAuthResult=${base64url({ id: 42 })}`)).toBeNull();
    expect(readTelegramRedirect(`#tgAuthResult=${base64url(false)}`)).toBeNull();
  });
});

describe("providerButtonWidth", () => {
  it("matches the container so Telegram's and Google's buttons are equally wide", () => {
    expect(providerButtonWidth(320)).toBe(320);
  });

  it("stays inside the 200–400px Google draws its button at", () => {
    expect(providerButtonWidth(0)).toBe(400);
    expect(providerButtonWidth(150)).toBe(200);
    expect(providerButtonWidth(900)).toBe(400);
  });
});
