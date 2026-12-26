import { describe, expect, it } from "vitest";
import { readTelegramButtonLogin, readTelegramRedirect, withoutTelegramLogin } from "./telegram-sign-in";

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

describe("readTelegramButtonLogin", () => {
  const query = (fields: Record<string, string | number>) =>
    `?${new URLSearchParams(Object.entries(fields).map(([key, value]) => [key, String(value)]))}`;

  it("reads every signed field the bot's button adds to the address, and nothing else", () => {
    const full = { ...user, first_name: "Аня & Co", last_name: "+1", photo_url: "https://t.me/i/userpic/a.jpg" };
    expect(readTelegramButtonLogin(query({ ...full, next: "/learn/" }))).toEqual(full);
  });

  it("leaves only the page to return to in the address", () => {
    expect(withoutTelegramLogin(query({ next: "/learn/?a=1", ...user }))).toBe("?next=%2Flearn%2F%3Fa%3D1");
    expect(withoutTelegramLogin(query(user))).toBe("");
  });

  it("ignores an address without a complete login", () => {
    expect(readTelegramButtonLogin("")).toBeNull();
    expect(readTelegramButtonLogin("?next=%2Flearn%2F")).toBeNull();
    expect(readTelegramButtonLogin(query({ id: 42, auth_date: 1 }))).toBeNull();
    expect(readTelegramButtonLogin(query({ ...user, id: "abc" }))).toBeNull();
  });
});
