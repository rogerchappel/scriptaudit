import { discoverMakeTargets } from "./makefile.js";
import { discoverMarkdownCommands } from "./markdown.js";
import { discoverPackageScripts } from "./package-json.js";
import { discoverTaskFiles } from "./taskfiles.js";
import { discoverWorkspaceHints } from "./workspace.js";
import type { CommandSource } from "../types.js";

export interface DiscoveryResult {
  sources: CommandSource[];
  diagnostics: string[];
}

export async function discoverCommands(root: string): Promise<CommandSource[]> {
  return (await discoverCommandsWithDiagnostics(root)).sources;
}

export async function discoverCommandsWithDiagnostics(root: string): Promise<DiscoveryResult> {
  const [packages, make, markdown, tasks, workspace] = await Promise.all([
    discoverPackageScripts(root),
    discoverMakeTargets(root),
    discoverMarkdownCommands(root),
    discoverTaskFiles(root),
    discoverWorkspaceHints(root)
  ]);
  return {
    sources: [packages, make, markdown, tasks, workspace.sources]
      .flat()
      .sort((left, right) => left.id.localeCompare(right.id)),
    diagnostics: workspace.diagnostics
  };
}
