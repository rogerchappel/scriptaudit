import { renderJson } from "./json.js";
import { renderMarkdown } from "./markdown.js";
import { renderSarif } from "./sarif.js";
import type { AuditReport } from "../types.js";

export type OutputFormat = "markdown" | "json" | "sarif";

export function renderReport(report: AuditReport, format: OutputFormat): string {
  if (format === "json") return renderJson(report);
  if (format === "sarif") return renderSarif(report);
  return renderMarkdown(report);
}
