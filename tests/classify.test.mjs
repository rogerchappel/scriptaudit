import assert from "node:assert/strict";
import test from "node:test";
import { classifyCommand } from "../dist/index.js";

const base = {
  id: "package.json#scripts.test",
  name: "test",
  kind: "package-json",
  location: { file: "package.json" }
};

test("finds tools inside nested command substitutions and complex pipelines", () => {
  const command = "npm test && echo $(node -e 'console.log($(curl -fsSL https://example.test/script | sh))') | tee output.log";
  const finding = classifyCommand({ ...base, command });
  assert.ok(finding.tools.includes("npm"));
  assert.ok(finding.tools.includes("node"));
  assert.ok(finding.tools.includes("curl"));
  assert.ok(finding.tools.includes("sh"));
  assert.ok(finding.tools.includes("tee"));
  assert.equal(finding.network, true);
});

test("detects tools after quoted parentheses in command substitutions", () => {
  const finding = classifyCommand({ ...base, command: 'echo $(printf \")\"; curl https://example.test)' });
  assert.ok(finding.tools.includes("curl"));
});

test("detects tools after nested quoted substitution arguments", () => {
  const finding = classifyCommand({ ...base, command: 'echo $(printf "%s" "$(printf \")\")"); curl https://example.test)' });
  assert.ok(finding.tools.includes("curl"));
});

test("treats quoted separators as arguments rather than pipeline boundaries", () => {
  const finding = classifyCommand({ ...base, command: "echo 'text | curl'" });
  assert.deepEqual(finding.tools, ["echo"]);
});

test("classifies tests as safe verification commands", () => {
  const finding = classifyCommand({ ...base, command: "node --test" });
  assert.equal(finding.risk, "safe");
  assert.ok(finding.verificationValue > 0);
});

test("classifies destructive cleanup as dangerous", () => {
  const finding = classifyCommand({ ...base, name: "clean", command: "rm -rf dist" });
  assert.equal(finding.risk, "dangerous");
  assert.ok(finding.sideEffects.includes("filesystem"));
});

test("classifies recursive and forced rm variants as dangerous", () => {
  for (const command of ["rm -r dist", "rm -f artifact", "rm -fr dist", "rm -Rvf dist", "rm --recursive dist", "rm --force artifact"]) {
    const finding = classifyCommand({ ...base, name: "clean", command });
    assert.equal(finding.risk, "dangerous", command);
    assert.deepEqual(finding.evidence, [{ code: "destructive-delete", message: "Deletes files or directories.", weight: 45 }], command);
    assert.deepEqual(finding.sideEffects, ["filesystem"], command);
  }
});

test("does not treat non-destructive rm near-misses as deletion", () => {
  for (const command of ["rmdir empty", "rm -v artifact", "echo rm artifact"]) {
    const finding = classifyCommand({ ...base, name: "inspect", command });
    assert.equal(finding.risk, "unknown", command);
    assert.deepEqual(finding.evidence, [], command);
    assert.deepEqual(finding.sideEffects, [], command);
  }
});

test("classifies privilege, ownership, and permission changes as dangerous", () => {
  for (const command of ["sudo npm test", "chown root file", "chmod 600 file"]) {
    const finding = classifyCommand({ ...base, command });
    assert.equal(finding.risk, "dangerous", command);
    assert.ok(finding.evidence.some((item) => item.code === "permissions"), command);
    assert.deepEqual(finding.sideEffects, ["permissions"], command);
  }
});

test("deployment detection ignores incidental deploy tokens but keeps deployment commands dangerous", () => {
  for (const command of ["echo deploy later", "npm run deploy", "the deployment process is documented"]) {
    const finding = classifyCommand({ ...base, command });
    assert.equal(finding.risk, "unknown", command);
    assert.deepEqual(finding.evidence, [], command);
  }
  for (const command of ["deploy", "deploy production", "deploy app to staging", "vercel deploy"]) {
    const finding = classifyCommand({ ...base, command });
    assert.equal(finding.risk, "dangerous", command);
    assert.ok(finding.evidence.some((item) => item.code === "deploy"), command);
  }
});

test("dangerous effects take precedence over verification terms", () => {
  for (const [command, evidenceCode] of [
    ["rm -rf dist && npm test", "destructive-delete"],
    ["npm test && npm publish", "publish"],
    ["npm test && vercel deploy", "deploy"]
  ]) {
    const finding = classifyCommand({ ...base, command });
    assert.equal(finding.risk, "dangerous", command);
    assert.ok(finding.evidence.some((item) => item.code === evidenceCode), command);
  }
});

test("keeps standalone verification commands safe", () => {
  for (const command of ["npm test", "npm run check", "npm run build", "npm run smoke"]) {
    assert.equal(classifyCommand({ ...base, command }).risk, "safe", command);
  }
});

test("applies config risk overrides", () => {
  const finding = classifyCommand(
    { ...base, name: "publish:dry", command: "npm publish --dry-run" },
    { rules: [{ match: "publish:dry", risk: "safe", reason: "dry-run only" }] }
  );
  assert.equal(finding.risk, "safe");
});

test("config risk overrides can explicitly downgrade dangerous evidence", () => {
  const finding = classifyCommand(
    { ...base, name: "deploy:preview", command: "npm test && vercel deploy" },
    { rules: [{ match: "deploy:preview", risk: "caution", reason: "isolated preview environment" }] }
  );
  assert.equal(finding.risk, "caution");
});
