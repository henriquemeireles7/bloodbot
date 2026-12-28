import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const src = ["outputs.js", "rakazo_ux.js"].map(file =>
  readFileSync(new URL(`../web/${file}`, import.meta.url), "utf8")
).join("\n");

function pageFixture() {
  const calls = [], timers = [], slots = { "rk-pg-live": {}, "rk-pg-detail": { innerHTML: "draft" } };
  const ctx = {
    S: { tab: "pages" }, localStorage: { getItem: () => null },
    document: {
      hidden: false, readyState: "loading", addEventListener() {},
      getElementById: id => slots[id], querySelectorAll: () => [],
    },
    setTimeout(cb) { timers.push(cb); return timers.length; },
    clearTimeout(id) { if (id) timers[id-1] = null; },
    api(url) { return new Promise(resolve => calls.push({ url, resolve })); },
  };
  runInNewContext(src + "\nthis.state = RK;", ctx);
  ctx.state.curPage = { id: "p", rev_num: 1, live_sources_json: '[{"id":"s"}]' };
  return { ctx, calls, timers, slots };
}

test("unchanged, hidden and coalesced hints do not issue extra reads", () => {
  const { ctx, calls, timers } = pageFixture();
  ctx.document.hidden = true;
  ctx.rkPageSignal("a");
  expect(timers.length).toBe(0);
  ctx.document.hidden = false;
  ctx.rkPageSignal("b");
  ctx.rkPageSignal("c");
  expect(timers.length).toBe(1);
  timers[0]();
  ctx.rkPageSignal("c");
  expect(calls.map(c => c.url)).toEqual(["/api/pages/p/refresh"]);
  expect(timers.length).toBe(1);
});

test("stale replies cannot replace current results, notes or another page", async () => {
  const { ctx, calls, slots } = pageFixture();
  const result = { ok: true, page_id: "p", rev_num: 1 };
  const old = ctx.rkRefreshPageLive(true), latest = ctx.rkRefreshPageLive(true);
  calls[1].resolve({ ...result, sources: [{ id: "s", ok: true, rows: [["fresh"]] }] });
  await latest;
  calls[0].resolve({ ...result, sources: [] });
  await old;
  const failed = ctx.rkRefreshPageLive(true);
  calls[2].resolve({ ...result, used_fallback: true, sources: [{ id: "s", ok: false }] });
  await failed;
  expect(slots["rk-pg-live"].innerHTML).toContain("fresh");
  expect(slots["rk-pg-live"].innerHTML).toContain("Last available");
  expect(slots["rk-pg-detail"].innerHTML).toBe("draft");
  const pending = ctx.rkRefreshPageLive(true);
  ctx.state.curPage = { id: "other" };
  slots["rk-pg-live"].innerHTML = "other page";
  calls[3].resolve({ ...result, sources: [] });
  await pending;
  expect(slots["rk-pg-live"].innerHTML).toBe("other page");
});
