// Build a release archive for this machine, or merge checksums.
//
//   bun tools/release.ts build [--out dist]   -> dist/bloodbot-<os>-<arch>.tar.gz (+ .sha256)
//   bun tools/release.ts sums  [--out dist]   -> dist/SHA256SUMS from every archive in dist
//
// Run `build` on Linux x86-64 and on a Mac (arm64), copy both archives and
// .sha256 files into one dist/, run `sums`, then publish with
//   gh release create vX.Y.Z dist/*.tar.gz dist/SHA256SUMS --title vX.Y.Z --notes-file notes.md
import { $ } from "bun";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

// Picked in the speed rounds; see docs/BENCHMARKS.md.
const BUILD_FLAGS = ["--release", "--opt", "z"];

const args = Bun.argv.slice(2);
const cmd = args[0] ?? "build";
const outIdx = args.indexOf("--out");
const out = outIdx >= 0 ? args[outIdx + 1] : "dist";

function target(): string {
  const os = process.platform === "darwin" ? "darwin" : process.platform === "linux" ? "linux" : "";
  const arch = process.arch === "arm64" ? "arm64" : process.arch === "x64" ? "x86_64" : "";
  if (!os || !arch) throw new Error(`unsupported platform ${process.platform}/${process.arch}`);
  return `${os}-${arch}`;
}

async function sha256(path: string): Promise<string> {
  const h = new Bun.CryptoHasher("sha256");
  h.update(await Bun.file(path).arrayBuffer());
  return h.digest("hex");
}

async function build() {
  const name = `bloodbot-${target()}.tar.gz`;
  const stage = join(out, "stage");
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(stage, { recursive: true });
  const t0 = performance.now();
  await $`bun tools/gen-web-assets.ts`.quiet();
  await $`blood build ${BUILD_FLAGS} -o ${join(stage, "bloodbot")}`;
  const secs = ((performance.now() - t0) / 1000).toFixed(1);
  const ver = (await $`${join(stage, "bloodbot")} version`.text()).trim();
  if (process.platform === "darwin") await $`codesign --force --sign - ${join(stage, "bloodbot")}`.quiet();
  for (const f of ["LICENSE", "README.md"]) if (existsSync(f)) await $`cp ${f} ${stage}/`;
  await $`tar -czf ${join(out, name)} -C ${stage} .`;
  rmSync(stage, { recursive: true, force: true });
  const sum = await sha256(join(out, name));
  await Bun.write(join(out, `${name}.sha256`), `${sum}  ${name}\n`);
  const size = (Bun.file(join(out, name)).size / 1e6).toFixed(2);
  console.log(`${ver}: ${join(out, name)} ${size} MB, built in ${secs} s\n${sum}  ${name}`);
}

async function sums() {
  const lines: string[] = [];
  for (const f of readdirSync(out).filter((f) => f.endsWith(".tar.gz")).sort()) {
    lines.push(`${await sha256(join(out, f))}  ${f}`);
  }
  if (!lines.length) throw new Error(`no .tar.gz in ${out}`);
  await Bun.write(join(out, "SHA256SUMS"), lines.join("\n") + "\n");
  console.log(lines.join("\n"));
}

if (cmd === "build") await build();
else if (cmd === "sums") await sums();
else throw new Error(`usage: bun tools/release.ts build|sums [--out dist]`);
