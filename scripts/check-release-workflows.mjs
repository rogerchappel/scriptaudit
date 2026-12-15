import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const release = await readFile(".github/workflows/release.yml", "utf8");
const dryRun = await readFile(".github/workflows/release-dry-run.yml", "utf8");
const trustedPublishingNpmVersion = "11.5.1";

function assertVersionTagTrigger(workflow) {
  const trigger = workflow.match(/^on:\s*\n([\s\S]*?)(?=^\S|\Z)/m)?.[1];
  assert.ok(trigger, "release workflow must declare a trigger");
  assert.match(trigger, /^  push:\s*\n    tags:\s*\n      - ['"]v\*\.\*\.\*['"]\s*$/m,
    "release workflow must run only for version tags");
  assert.doesNotMatch(trigger, /^\s+(?:branches|pull_request|workflow_dispatch|schedule):/m,
    "release workflow must not declare non-version triggers");
  assert.equal((trigger.match(/^  [a-z_]+:/gm) ?? []).length, 1,
    "release workflow must declare only the version-tag push trigger");
  const workflowPrefix = workflow.slice(0, workflow.indexOf("\non:") + 1);
  assert.equal(workflowPrefix.trim(), "name: Release",
    "release workflow must not declare triggers before its trigger block");
}

function assertTrustedPublishingNpm(workflow, name) {
  const prepareIndex = workflow.indexOf("- name: Prepare trusted publishing npm");
  const installIndex = workflow.indexOf("- name: Install dependencies");

  assert.notEqual(prepareIndex, -1, `${name} must prepare npm for trusted publishing`);
  assert.ok(prepareIndex < installIndex, `${name} must prepare trusted publishing npm before dependency installation`);
  assert.match(workflow, new RegExp(`NPM_VERSION: ['"]?${trustedPublishingNpmVersion.replaceAll(".", "\\.")}['"]?`), `${name} must declare NPM_VERSION ${trustedPublishingNpmVersion}`);
  const preparation = workflow.slice(prepareIndex, installIndex);
  assert.match(preparation, /npm install --global npm@\$NPM_VERSION/, `${name} must install npm using NPM_VERSION`);
  assert.match(preparation, /npm --version/, `${name} must print the effective npm version`);
  assert.match(preparation, /test \"\$\(npm --version\)\" = \"\$NPM_VERSION\"/, `${name} must verify the installed npm version`);
}

function assertSinglePack(workflow, name) {
  assert.equal(workflow.match(/\bnpm pack\b/g)?.length ?? 0, 1, `${name} must pack exactly once`);
  assert.match(workflow, /id: package/);
  assert.match(workflow, /npm pack --json/);
  assert.match(workflow, /echo "path=\$package_path" >> "\$GITHUB_OUTPUT"/);
}

assertVersionTagTrigger(release);
assertSinglePack(release, "release workflow");
assertSinglePack(dryRun, "release dry-run workflow");
assertTrustedPublishingNpm(release, "release workflow");
assertTrustedPublishingNpm(dryRun, "release dry-run workflow");
assert.match(release, /npm publish "\$\{\{ steps\.package\.outputs\.path \}\}" --access public --provenance/, "release workflow must publish the packed artifact publicly with provenance");
assert.match(release, /gh release create[\s\S]*"\$\{\{ steps\.package\.outputs\.path \}\}"/, "GitHub release must attach the same packed artifact");
assert.match(dryRun, /npm publish "\$\{\{ steps\.package\.outputs\.path \}\}" --dry-run --access public/, "dry run must publish the packed artifact without repacking");

console.log(`release workflows prepare npm ${trustedPublishingNpmVersion}, pack once, and reuse the package artifact`);
