import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const workflow = await readFile(".github/workflows/ci.yml", "utf8");

test("CI invokes the release workflow guard after installing dependencies", () => {
  const install = workflow.indexOf("npm ci");
  const guard = workflow.indexOf("npm run release:workflow-check");
  assert.notEqual(install, -1, "CI must install locked dependencies");
  assert.notEqual(guard, -1, "CI must run the release workflow guard");
  assert.ok(install < guard, "CI must install dependencies before running the guard");
});

test("CI runs the release readiness checklist after installing dependencies", () => {
  const install = workflow.indexOf("npm ci");
  const readiness = workflow.indexOf("npm run release:readiness");
  assert.notEqual(install, -1, "CI must install locked dependencies");
  assert.notEqual(readiness, -1, "CI must run the release readiness checklist");
  assert.ok(install < readiness, "CI must install dependencies before checking release readiness");
});

test("release workflow guard rejects non-version trigger mutations", async () => {
  const { mkdtemp, readFile: read, rm, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { spawnSync } = await import("node:child_process");
  const directory = await mkdtemp(join(tmpdir(), "scriptaudit-release-trigger-"));

  try {
    await (await import("node:fs/promises")).mkdir(join(directory, ".github/workflows"), { recursive: true });
    await (await import("node:fs/promises")).mkdir(join(directory, "scripts"), { recursive: true });
    const release = await read(".github/workflows/release.yml", "utf8");
    const guard = await read("scripts/check-release-workflows.mjs", "utf8");
    await writeFile(join(directory, ".github/workflows/release.yml"), release.replace("  push:", "  workflow_dispatch:\n  push:"));
    await writeFile(join(directory, ".github/workflows/release-dry-run.yml"), await read(".github/workflows/release-dry-run.yml", "utf8"));
    await writeFile(join(directory, "scripts/check-release-workflows.mjs"), guard);

    const result = spawnSync(process.execPath, [join(directory, "scripts/check-release-workflows.mjs")], { cwd: directory, encoding: "utf8" });
    assert.notEqual(result.status, 0, "guard must reject workflow_dispatch on release workflow");
    assert.match(result.stderr, /must not declare non-version triggers/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
