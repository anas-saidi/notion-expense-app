import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const origin = "https://example.com";
const css = "/_next/static/css/27bcd2045f8093b9.css";
const js = "/_next/static/chunks/app/page-27bcd2045f8093b9.js";
const asset = (type = "text/css", text = "asset") => new Response(text, {
  headers: { "content-type": type, "cache-control": "public, max-age=31536000, immutable" },
});

function boot({ seeded = [], fetchResponse = asset(), cacheFailure = false, script = source } = {}) {
  const entries = new Map(seeded.map(([path, value]) => [origin + path, value]));
  const handlers = {};
  const network = [];
  const cache = {
    match: async (request) => entries.get(request.url)?.clone(),
    put: async (request, response) => entries.set(request.url, response),
  };
  runInNewContext(script, {
    self: { location: { origin }, addEventListener(type, fn) { handlers[type] = fn; } },
    caches: { async open() { if (cacheFailure) throw new Error("quota"); return cache; }, match: cache.match },
    async fetch(request) { network.push(request.url); return fetchResponse.clone(); },
    URL,
  });
  return {
    entries, network,
    async request(path, opts = {}, navigation = false) {
      let output;
      const pending = [];
      const request = new Request(new URL(path, origin), opts);
      if (navigation) Object.defineProperty(request, "mode", { value: "navigate" });
      handlers.fetch({ request, respondWith(p) { output = p; }, waitUntil(p) { pending.push(p); } });
      const result = await output;
      await Promise.all(pending);
      return result;
    },
  };
}

test("warm launch CSS and JS do not wait for a network request", async () => {
  const sw = boot({ seeded: [[css, asset()], [js, asset("application/javascript")]] });
  assert.equal(await (await sw.request(css)).text(), "asset");
  assert.equal(await (await sw.request(js)).text(), "asset");
  assert.deepEqual(sw.network, []);
});

test("a new hash must fetch once, then is reusable", async () => {
  const sw = boot({ seeded: [[css.replace("27bcd", "14f8d"), asset("text/css", "old")]] });
  assert.equal(await (await sw.request(css)).text(), "asset");
  await sw.request(css);
  assert.deepEqual(sw.network, [origin + css]);
});

test("reject HTML, errors and non-immutable entries for fingerprinted assets", async () => {
  const sw = boot({ seeded: [[css, asset("text/html", "login")]], fetchResponse: new Response("unavailable", { status: 503 }) });
  assert.equal((await sw.request(css)).status, 503);
  assert.equal(sw.network.length, 1);
  assert.equal(await sw.entries.get(origin + css).text(), "login");
  const plain = boot({ fetchResponse: new Response("fresh", { headers: { "content-type": "text/css" } }) });
  await plain.request(css);
  assert.equal(plain.entries.size, 0);
});

test("bypass the worker for document, session and financial mutations", async () => {
  const sw = boot();
  assert.equal(await sw.request("/", {}, true), undefined);
  assert.equal(await sw.request("/api/accounts"), undefined);
  assert.equal(await sw.request("/api/auth/session"), undefined);
  assert.equal(await sw.request("/api/expense", { method: "POST", body: "{}" }), undefined);
  assert.deepEqual(sw.network, []);
  assert.equal(sw.entries.size, 0);
});

test("reload and no-store do not reuse stored code; cache failure still loads", async () => {
  const sw = boot({ seeded: [[css, asset("text/css", "cached")]] });
  assert.equal(await (await sw.request(css, { cache: "reload" })).text(), "asset");
  assert.equal(await (await sw.request(css, { cache: "no-store" })).text(), "asset");
  const noStorage = boot({ cacheFailure: true });
  assert.equal(await (await noStorage.request(css)).text(), "asset");
});

test("unhashed styles and third-party requests do not take the shortcut", async () => {
  const unhashed = "/_next/static/css/style.css";
  const foreign = "https://elsewhere.example" + css;
  const sw = boot({ seeded: [[unhashed, asset("text/css", "old")]] });
  assert.equal(await (await sw.request(unhashed)).text(), "asset");
  await sw.request(foreign);
  assert.deepEqual(sw.network, [origin + unhashed, foreign]);
});
