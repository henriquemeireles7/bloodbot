// Measures one bloodbot binary on this machine and prints a Markdown table.
//   bun tools/bench.ts [--bin ./bloodbot] [--port 7899] [--json]
// Uses a throwaway home folder, so your real agents and chats are untouched.
// The "mock" provider answers in-process, so dispatch numbers are bloodbot's
// own overhead, not a model's thinking time.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const argv = Bun.argv.slice(2);
const flag = (name: string, dflt: string) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt;
};
const bin = resolve(flag("--bin", "./bloodbot"));
const port = Number(flag("--port", "7899"));
const asJson = argv.includes("--json");
const base = `http://127.0.0.1:${port}`;
const home = mkdtempSync(join(tmpdir(), "bloodbot-bench-"));
const env = { ...process.env, BLOODBOT_HOME: home };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};
const r2 = (n: number) => Math.round(n * 100) / 100;

async function rssKb(pid: number): Promise<number> {
  if (process.platform === "linux") {
    const m = (await Bun.file(`/proc/${pid}/status`).text()).match(/VmRSS:\s+(\d+)/);
    return m ? Number(m[1]) : 0;
  }
  const out = Bun.spawnSync(["ps", "-o", "rss=", "-p", String(pid)]).stdout.toString().trim();
  return Number(out) || 0;
}

// CPU time the server has used so far, in ms (user + system).
async function cpuMs(pid: number): Promise<number> {
  if (process.platform === "linux") {
    const f = (await Bun.file(`/proc/${pid}/stat`).text()).split(") ")[1].split(" ");
    return (Number(f[11]) + Number(f[12])) * 10;
  }
  const t = Bun.spawnSync(["ps", "-o", "time=", "-p", String(pid)]).stdout.toString().trim();
  const parts = t.split(":").map(Number);
  return parts.reduce((acc, x) => acc * 60 + x, 0) * 1000;
}

async function healthy(): Promise<boolean> {
  try {
    return (await fetch(`${base}/api/health`)).ok;
  } catch {
    return false;
  }
}

function startServer() {
  return Bun.spawn([bin, "serve", "--port", String(port)], { env, cwd: home, stdout: "ignore", stderr: "ignore" });
}

async function stop(p: ReturnType<typeof startServer>) {
  p.kill();
  await p.exited;
  for (let i = 0; i < 200 && (await healthy()); i++) await sleep(5);
}

async function timeMany(n: number, fn: () => Promise<unknown>): Promise<number[]> {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = performance.now();
    await fn();
    out.push(performance.now() - t);
  }
  return out;
}

const post = (path: string, body: unknown) =>
  fetch(`${base}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());

if (await healthy()) {
  console.error(`port ${port} is busy; pass --port N`);
  process.exit(2);
}

// 1. Cold start: launch -> first 200 from /api/health, five times.
const cold: number[] = [];
for (let i = 0; i < 5; i++) {
  const t = performance.now();
  const p = startServer();
  while (!(await healthy())) await sleep(1);
  cold.push(performance.now() - t);
  await stop(p);
}

const srv = startServer();
while (!(await healthy())) await sleep(2);
await sleep(300);
const idleKb = await rssKb(srv.pid);

// 2. Dispatch: one mock agent, synchronous turns and async run starts.
await post("/api/agents", { id: "ag_bench", name: "Bench", provider: "mock" });
const cpu0 = await cpuMs(srv.pid);
const sync = await timeMany(30, () => post("/api/chat/send", { agent_id: "ag_bench", prompt: "ping" }));
const cpuPerTurn = (await cpuMs(srv.pid) - cpu0) / 30;
const asyncStart = await timeMany(20, () => post("/api/chat/send", { agent_id: "ag_bench", prompt: "ping", async: true }));
await sleep(1500);

// 3. Memory per agent: add 100 agents with a chat each.
const beforeAgentsKb = await rssKb(srv.pid);
for (let i = 0; i < 100; i++) {
  await post("/api/agents", { id: `ag_b${i}`, name: `Bench ${i}`, provider: "mock" });
  await post("/api/chat/send", { agent_id: `ag_b${i}`, prompt: "hello" });
}
await sleep(300);
const afterAgentsKb = await rssKb(srv.pid);

// 4. Plain requests.
const health = await timeMany(200, () => fetch(`${base}/api/health`).then((r) => r.text()));
const agents = await timeMany(200, () => fetch(`${base}/api/agents`).then((r) => r.text()));
const ui = await timeMany(200, () => fetch(`${base}/`).then((r) => r.text()));
const activeKb = await rssKb(srv.pid);
await stop(srv);
rmSync(home, { recursive: true, force: true });

const sizeMb = r2(Bun.file(bin).size / 1e6);
const res = {
  os: `${process.platform}-${process.arch}`,
  binary_mb: sizeMb,
  cold_start_ms: { p50: r2(pct(cold, 50)), max: r2(Math.max(...cold)) },
  idle_rss_mb: r2(idleKb / 1024),
  active_rss_mb: r2(activeKb / 1024),
  rss_per_agent_kb: r2((afterAgentsKb - beforeAgentsKb) / 100),
  cpu_per_turn_ms: r2(cpuPerTurn),
  dispatch_sync_ms: { p50: r2(pct(sync, 50)), p95: r2(pct(sync, 95)) },
  dispatch_async_ms: { p50: r2(pct(asyncStart, 50)), p95: r2(pct(asyncStart, 95)) },
  health_ms: { p50: r2(pct(health, 50)), p95: r2(pct(health, 95)) },
  agents_ms: { p50: r2(pct(agents, 50)), p95: r2(pct(agents, 95)) },
  ui_ms: { p50: r2(pct(ui, 50)), p95: r2(pct(ui, 95)) },
};

if (asJson) {
  console.log(JSON.stringify(res, null, 2));
} else {
  const rows: [string, string][] = [
    ["Machine", res.os],
    ["Binary", `${res.binary_mb} MB`],
    ["Cold start (launch to first reply)", `${res.cold_start_ms.p50} ms (max ${res.cold_start_ms.max})`],
    ["Memory, idle", `${res.idle_rss_mb} MB`],
    ["Memory, after 101 agents and 150 turns", `${res.active_rss_mb} MB`],
    ["Memory per extra agent", `${res.rss_per_agent_kb} KB`],
    ["Turn dispatch, mock provider (p50 / p95)", `${res.dispatch_sync_ms.p50} / ${res.dispatch_sync_ms.p95} ms`],
    ["Server CPU per turn", `${res.cpu_per_turn_ms} ms`],
    ["Background run start (p50 / p95)", `${res.dispatch_async_ms.p50} / ${res.dispatch_async_ms.p95} ms`],
    ["GET /api/health (p50 / p95)", `${res.health_ms.p50} / ${res.health_ms.p95} ms`],
    ["GET /api/agents (p50 / p95)", `${res.agents_ms.p50} / ${res.agents_ms.p95} ms`],
    ["GET / (p50 / p95)", `${res.ui_ms.p50} / ${res.ui_ms.p95} ms`],
  ];
  console.log("| Measure | Result |\n|---|---|");
  for (const [k, v] of rows) console.log(`| ${k} | ${v} |`);
}
