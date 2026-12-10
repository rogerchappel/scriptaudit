import assert from "node:assert/strict";
import test from "node:test";
import { renderReport } from "../dist/index.js";

const finding = {
  id: "package.json#scripts.deploy", name: "deploy", command: "npm publish", kind: "package-json",
  location: { file: "scripts/package.json", line: 12 }, risk: "dangerous", score: 20,
  evidence: [], tools: ["npm"], sideEffects: ["publish"], network: true, verificationValue: 0
};
const report = {
  root: "/repo", generatedAt: "ignored", summary: { safe: 0, caution: 0, dangerous: 1, unknown: 0, total: 1 },
  commands: [finding], recommendedSequence: [], diagnostics: []
};

test("SARIF rendering is deterministic and maps findings to SARIF 2.1.0 results", () => {
  const output = renderReport(report, "sarif");
  assert.equal(output, renderReport(report, "sarif"));
  const sarif = JSON.parse(output);
  assert.equal(sarif.version, "2.1.0");
  assert.equal(sarif.$schema, "https://json.schemastore.org/sarif-2.1.0.json");
  assert.equal(sarif.runs[0].tool.driver.name, "ScriptAudit");
  assert.equal(sarif.runs[0].results[0].ruleId, "risk-dangerous");
  assert.equal(sarif.runs[0].results[0].level, "error");
  assert.equal(sarif.runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri, "scripts/package.json");
  assert.equal(sarif.runs[0].results[0].locations[0].physicalLocation.region.startLine, 12);
});
