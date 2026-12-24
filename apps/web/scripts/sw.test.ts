import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { injectBuild } from "./service-worker";

const SOURCE = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const ORIGIN = "https://app.test";

interface FakeRequest {
  url: string;
  method: string;
  mode: string;
}

type Listener = (event: Record<string, unknown>) => void;
type Network = (request: FakeRequest) => Promise<Response>;

const keyOf = (input: FakeRequest | string): string => (typeof input === "string" ? input : input.url);

/** Runs public/sw.js against an in-memory Cache Storage and a scripted network. */
function loadWorker(options: {
  build: boolean;
  network: Network;
  presetCaches?: string[];
  updating?: boolean;
  open?: string[];
}) {
  const store = new Map<string, Map<string, Response>>((options.presetCaches ?? []).map((name) => [name, new Map()]));
  const open = async (name: string) => {
    const entries = store.get(name) ?? new Map<string, Response>();
    store.set(name, entries);
    return {
      match: async (input: FakeRequest | string) => entries.get(keyOf(input))?.clone(),
      put: async (input: FakeRequest | string, response: Response) => void entries.set(keyOf(input), response),
      keys: async () => [...entries.keys()].map((url) => ({ url })),
      delete: async (input: FakeRequest | string) => entries.delete(keyOf(input)),
      addAll: async (urls: string[]) => {
        for (const url of urls) {
          const absolute = new URL(url, ORIGIN).href;
          entries.set(absolute, await options.network({ url: absolute, method: "GET", mode: "cors" }));
        }
      },
    };
  };
  const caches = {
    open,
    keys: async () => [...store.keys()],
    delete: async (name: string) => store.delete(name),
    match: async (input: FakeRequest | string) => {
      for (const entries of store.values()) {
        const hit = entries.get(keyOf(input));
        if (hit) return hit.clone();
      }
      return undefined;
    },
  };
  const listeners: Record<string, Listener> = {};
  const windows = (options.open ?? []).map((path) => ({
    url: new URL(path, ORIGIN).href,
    navigate: vi.fn(async (_url: string) => null),
  }));
  const self = {
    registration: { active: options.updating ? {} : null },
    location: new URL(ORIGIN),
    addEventListener: (type: string, listener: Listener) => {
      listeners[type] = listener;
    },
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn(async () => undefined), matchAll: async () => windows },
  };
  const code = options.build
    ? injectBuild(SOURCE, { version: "v2", precache: ["/", "/translate/", "/_astro/app.js"] })
    : SOURCE;
  new Function("self", "caches", "fetch", code)(self, caches, options.network);

  async function lifecycle(type: "install" | "activate"): Promise<void> {
    const pending: Promise<unknown>[] = [];
    listeners[type]?.({ waitUntil: (promise: Promise<unknown>) => pending.push(promise) });
    await Promise.all(pending);
  }

  async function request(path: string, init: { mode?: string; method?: string } = {}): Promise<Response | null> {
    let answer: Promise<Response> | null = null;
    listeners.fetch?.({
      request: { url: new URL(path, ORIGIN).href, method: init.method ?? "GET", mode: init.mode ?? "cors" },
      respondWith: (response: Promise<Response>) => {
        answer = response;
      },
      waitUntil: () => undefined,
    });
    return answer;
  }

  return { store, self, windows, lifecycle, request, message: (data: unknown) => listeners.message?.({ data }) };
}

const site: Network = async (request) => new Response(`page ${new URL(request.url).pathname}`);
const offline: Network = async () => {
  throw new TypeError("Failed to fetch");
};

async function installedWorker(network: { current: Network }) {
  const worker = loadWorker({ build: true, network: (request) => network.current(request) });
  await worker.lifecycle("install");
  await worker.lifecycle("activate");
  return worker;
}

describe("service worker", () => {
  it("opens a saved page with no connection, whatever the link's query or slash", async () => {
    const network = { current: site };
    const worker = await installedWorker(network);
    network.current = offline;

    expect(await (await worker.request("/translate/?q=hola", { mode: "navigate" }))?.text()).toBe("page /translate/");
    expect(await (await worker.request("/translate", { mode: "navigate" }))?.text()).toBe("page /translate/");
  });

  it("falls back to the start page offline on an address the app never had", async () => {
    const network = { current: site };
    const worker = await installedWorker(network);
    network.current = offline;

    expect(await (await worker.request("/somewhere/", { mode: "navigate" }))?.text()).toBe("page /");
  });

  it("never answers the API from a cache", async () => {
    const worker = await installedWorker({ current: site });

    expect(await worker.request("/api/me")).toBeNull();
    expect(await worker.request("/api/translate", { method: "POST" })).toBeNull();
  });

  it("keeps a flag picture after it was shown once", async () => {
    const network = { current: site };
    const worker = await installedWorker(network);
    await (await worker.request("/_astro/cz.abc.svg"))?.text();
    network.current = offline;

    expect(await (await worker.request("/_astro/cz.abc.svg"))?.text()).toBe("page /_astro/cz.abc.svg");
  });

  it("drops the previous version's shell on activation and keeps runtime files", async () => {
    const worker = loadWorker({ build: true, network: site, presetCaches: ["shell-v1", "runtime-v1"] });
    await worker.lifecycle("install");
    await worker.lifecycle("activate");

    expect([...worker.store.keys()].sort()).toEqual(["runtime-v1", "shell-v2"]);
  });

  it("drops an older build's chunks from the runtime cache on activation, keeping icons and this build's files", async () => {
    const worker = loadWorker({ build: true, network: site, presetCaches: ["runtime-v1"] });
    const runtime = worker.store.get("runtime-v1");
    for (const path of ["/_astro/old.123.js", "/_astro/app.js", "/icon-192.png"])
      runtime?.set(`${ORIGIN}${path}`, new Response(path));
    await worker.lifecycle("install");
    await worker.lifecycle("activate");

    expect([...(worker.store.get("runtime-v1")?.keys() ?? [])].sort()).toEqual([
      `${ORIGIN}/_astro/app.js`,
      `${ORIGIN}/icon-192.png`,
    ]);
  });

  it("waits for the page's go-ahead before taking over from an older version", async () => {
    const worker = loadWorker({ build: true, network: site });
    await worker.lifecycle("install");
    expect(worker.self.skipWaiting).not.toHaveBeenCalled();

    worker.message({ type: "SKIP_WAITING" });
    expect(worker.self.skipWaiting).toHaveBeenCalled();
  });

  it("replaces an old sign-in page by itself, as that page has no update button", async () => {
    const worker = loadWorker({ build: true, network: site, updating: true, open: ["/login/?next=%2Fprogress%2F"] });
    await worker.lifecycle("install");
    await worker.lifecycle("activate");

    expect(worker.self.skipWaiting).toHaveBeenCalled();
    expect(worker.windows[0]?.navigate).toHaveBeenCalledWith(`${ORIGIN}/login/?next=%2Fprogress%2F`);
  });

  it.each([
    ["another page is open too", { updating: true, open: ["/login/", "/translate/"] }],
    ["it is the first install, with nothing old to replace", { updating: false, open: ["/login/"] }],
  ])("leaves the sign-in page alone when %s", async (_case, options) => {
    const worker = loadWorker({ build: true, network: site, ...options });
    await worker.lifecycle("install");
    await worker.lifecycle("activate");

    expect(worker.self.skipWaiting).not.toHaveBeenCalled();
    expect(worker.windows[0]?.navigate).not.toHaveBeenCalled();
  });

  it("caches nothing in development, where pages change on every save", async () => {
    const worker = loadWorker({ build: false, network: site });
    await worker.lifecycle("install");

    expect(worker.store.size).toBe(0);
    expect(await worker.request("/translate/", { mode: "navigate" })).toBeNull();
  });
});
