import type { AuditReport, CommandFinding } from "../types.js";

const RISKS = ["safe", "caution", "dangerous", "unknown"] as const;

export function renderSarif(report: AuditReport): string {
  return `${JSON.stringify({
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [{
      tool: { driver: { name: "ScriptAudit", rules: RISKS.map((risk) => ({
        id: `risk-${risk}`,
        name: `ScriptAudit ${risk} command`,
        shortDescription: { text: `Command classified as ${risk}` }
      })) } },
      results: report.commands.map(toResult)
    }]
  }, null, 2)}\n`;
}

function toResult(command: CommandFinding) {
  return {
    ruleId: `risk-${command.risk}`,
    level: command.risk === "dangerous" ? "error" : command.risk === "caution" ? "warning" : "note",
    message: { text: `${command.name}: ${command.command}` },
    locations: [{ physicalLocation: {
      artifactLocation: { uri: command.location.file.replaceAll("\\", "/") },
      ...(command.location.line ? { region: { startLine: command.location.line } } : {})
    } }],
    properties: { risk: command.risk, score: command.score, findingId: command.id }
  };
}
