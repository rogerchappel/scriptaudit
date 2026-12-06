import path from "node:path";
import { parseDocument, isMap, isSeq, isScalar } from "yaml";
import { exists, readText } from "../files.js";
import type { CommandSource } from "../types.js";

export interface WorkspaceDiscovery {
  sources: CommandSource[];
  diagnostics: string[];
}

export async function discoverWorkspaceHints(root: string): Promise<WorkspaceDiscovery> {
  const workspaceFile = path.join(root, "pnpm-workspace.yaml");
  if (!(await exists(workspaceFile))) {
    return { sources: [], diagnostics: [] };
  }

  const text = await readText(workspaceFile);
  if (!text) {
    return { sources: [], diagnostics: [] };
  }

  const document = parseDocument(text);
  if (!isMap(document.contents)) return { sources: [], diagnostics: [] };
  const packagesNode = document.contents.get("packages", true);
  if (!isSeq(packagesNode)) return { sources: [], diagnostics: [] };

  const sources: CommandSource[] = [];
  const diagnostics: string[] = [];
  packagesNode.items.forEach((item, index) => {
    if (!isScalar(item) || typeof item.value !== "string" || item.value.length === 0) return;
    const workspace = item.value;
    if (!isSafeWorkspacePattern(workspace)) {
      diagnostics.push(`pnpm-workspace.yaml: excluded unsafe package declaration at packages[${index}].`);
      return;
    }
    sources.push({
      id: `pnpm-workspace.yaml#package-${index + 1}`,
      name: `workspace:${workspace}`,
      command: `pnpm --filter ${workspace} run`,
      kind: "npm-workspace",
      workspace,
      location: { file: "pnpm-workspace.yaml" }
    });
  });
  return { sources, diagnostics };
}

/** Keep pnpm package/glob filter syntax while excluding shell operators. */
function isSafeWorkspacePattern(value: string): boolean {
  return !/[\s;&|`$()<>\\\n\r]/.test(value);
}
