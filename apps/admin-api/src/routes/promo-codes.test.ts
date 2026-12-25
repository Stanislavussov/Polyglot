import Fastify from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const promoRepo = vi.hoisted(() => ({
  listCodes: vi.fn(),
  createCode: vi.fn(),
  setCodeActive: vi.fn(),
  listOpenGrants: vi.fn(),
  grantByHand: vi.fn(),
  endGrant: vi.fn(),
  prolongGrant: vi.fn(),
}));
const userRepo = vi.hoisted(() => ({ findById: vi.fn() }));

vi.mock("@polyglot/adapter-db", () => ({ promoRepository: promoRepo, userRepository: userRepo }));

const { promoCodeRoutes } = await import("./promo-codes.js");
const { installErrorHandler } = await import("../error-handler.js");

const SPRING = { code: "spring", features: ["etymology"], days: 60, maxActivations: 100, validUntil: "2027-03-01" };

async function buildApp(role = "superadmin") {
  const app = Fastify();
  installErrorHandler(app);
  app.decorateRequest("jwtVerify", async () => undefined);
  app.addHook("preHandler", async (request) => {
    request.adminUser = { adminId: 1, email: "admin@example.com", role };
  });
  await app.register(promoCodeRoutes);
  return app;
}

beforeEach(() => {
  vi.stubEnv("WEB_APP_ORIGIN", "https://learn.example.com/");
  vi.stubEnv("WEB_BOT_USERNAME", "example_bot");
  promoRepo.createCode.mockImplementation(async (input: object) => input);
  promoRepo.grantByHand.mockResolvedValue({ id: 1 });
  userRepo.findById.mockResolvedValue({ id: 7 });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("promo codes in the admin panel", () => {
  it("creates a code and hands out both links; the last day counts whole", async () => {
    const app = await buildApp();
    const res = await app.inject({ method: "POST", url: "/promo-codes", payload: SPRING });
    expect(res.statusCode).toBe(201);
    expect(res.json().links).toEqual({
      web: "https://learn.example.com/promo/SPRING",
      bot: "https://t.me/example_bot?start=promo_SPRING",
    });
    expect(promoRepo.createCode).toHaveBeenCalledWith(
      expect.objectContaining({ code: "SPRING", validUntil: new Date("2027-03-01T23:59:59.999Z") }),
    );
  });

  it("offers no website link where the website is not deployed", async () => {
    vi.stubEnv("WEB_APP_ORIGIN", "");
    promoRepo.listCodes.mockResolvedValue([{ code: "SPRING" }]);
    const app = await buildApp();
    expect((await app.inject({ method: "GET", url: "/promo-codes" })).json()[0].links.web).toBeNull();
  });

  it("refuses a taken code, a feature nobody may be given, and no feature at all", async () => {
    const app = await buildApp();
    const create = (patch: object) =>
      app.inject({ method: "POST", url: "/promo-codes", payload: { ...SPRING, ...patch } });
    expect((await create({ features: ["liveConversation"] })).statusCode).toBe(400);
    expect((await create({ features: [] })).statusCode).toBe(400);
    promoRepo.createCode.mockResolvedValue(null);
    expect((await create({})).statusCode).toBe(409);
  });

  it("opens and closes features for one person", async () => {
    const app = await buildApp();
    const payload = { features: ["mentor"], days: null };
    expect((await app.inject({ method: "POST", url: "/users/7/grants", payload })).statusCode).toBe(201);
    expect(promoRepo.grantByHand).toHaveBeenCalledWith(7, { ...payload, plan: null, limits: {} }, expect.any(Date));

    promoRepo.endGrant.mockResolvedValue(true);
    expect((await app.inject({ method: "DELETE", url: "/users/7/grants/3" })).statusCode).toBe(204);
    promoRepo.endGrant.mockResolvedValue(false);
    expect((await app.inject({ method: "DELETE", url: "/users/7/grants/3" })).statusCode).toBe(404);

    userRepo.findById.mockResolvedValue(null);
    expect((await app.inject({ method: "POST", url: "/users/8/grants", payload })).statusCode).toBe(404);
  });

  it("gives the extension only with a daily number, by hand and by code", async () => {
    const app = await buildApp();
    const gift = { features: ["extension"], days: null };
    const limits = (count: number) => ({ extension: { count, window: "day" } });
    const give = (payload: object) => app.inject({ method: "POST", url: "/users/7/grants", payload });
    expect((await give(gift)).statusCode).toBe(400);
    expect((await give({ ...gift, limits: limits(0) })).statusCode).toBe(400);
    expect((await give({ ...gift, limits: limits(100) })).statusCode).toBe(201);
    expect(promoRepo.grantByHand).toHaveBeenCalledWith(
      7,
      { ...gift, plan: null, limits: limits(100) },
      expect.any(Date),
    );

    const code = (extra: object) =>
      app.inject({ method: "POST", url: "/promo-codes", payload: { ...SPRING, features: ["extension"], ...extra } });
    expect((await code({})).statusCode).toBe(400);
    expect((await code({ limits: limits(50) })).statusCode).toBe(201);
    expect(promoRepo.createCode).toHaveBeenCalledWith(expect.objectContaining({ limits: limits(50) }));
  });

  it("gives a whole plan only with days and without single features, and says when the person keeps theirs", async () => {
    const app = await buildApp();
    const plan = { plan: "pro", features: [], days: 60 };
    const give = (patch: object) =>
      app.inject({ method: "POST", url: "/users/7/grants", payload: { ...plan, ...patch } });
    const code = (patch: object) =>
      app.inject({ method: "POST", url: "/promo-codes", payload: { ...SPRING, ...plan, ...patch } });
    for (const wrong of [{ days: null }, { features: ["mentor"] }, { plan: "free" }]) {
      expect((await give(wrong)).statusCode).toBe(400);
      expect((await code(wrong)).statusCode).toBe(400);
    }
    expect((await code({})).statusCode).toBe(201);
    expect((await give({})).statusCode).toBe(201);
    promoRepo.grantByHand.mockResolvedValue(null);
    expect((await give({})).statusCode).toBe(409);
  });

  it("adds days to an open grant", async () => {
    const app = await buildApp();
    const add = (days: number) => app.inject({ method: "PUT", url: "/users/7/grants/3", payload: { days } });
    promoRepo.prolongGrant.mockResolvedValue({ id: 3 });
    expect((await add(30)).statusCode).toBe(200);
    expect(promoRepo.prolongGrant).toHaveBeenCalledWith(7, 3, 30, expect.any(Date));
    expect((await add(0)).statusCode).toBe(400);
    promoRepo.prolongGrant.mockResolvedValue(null);
    expect((await add(30)).statusCode).toBe(404);
  });

  it.each([
    ["POST", "/promo-codes", SPRING],
    ["PUT", "/promo-codes/SPRING/active", { isActive: false }],
    ["POST", "/users/7/grants", { features: ["mentor"], days: 60 }],
    ["PUT", "/users/7/grants/3", { days: 30 }],
    ["DELETE", "/users/7/grants/3", undefined],
  ] as const)("keeps %s %s to a superadmin", async (method, url, payload) => {
    const app = await buildApp("editor");
    const res = await app.inject({ method, url, ...(payload && { payload }) });
    expect(res.statusCode).toBe(403);
    expect(promoRepo.createCode).not.toHaveBeenCalled();
    expect(promoRepo.grantByHand).not.toHaveBeenCalled();
  });
});
