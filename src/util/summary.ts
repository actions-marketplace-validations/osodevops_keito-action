import type { RunResult } from "../types";
import { formatHours } from "./duration";

export function buildStepSummary(result: RunResult): string {
  const lines = ["## Keito Time Track", ""];

  if (result.entriesCreated.length > 0) {
    lines.push("| Entry | Duration | Project | Task |");
    lines.push("| --- | ---: | --- | --- |");
    for (const entry of result.entriesCreated) {
      lines.push(
        `| \`${entry.id}\` | ${formatHours(entry.hours)} | \`${entry.projectId}\` | \`${entry.taskId}\` |`
      );
    }
    lines.push("");
    lines.push(`Total: ${formatHours(result.totalHours)}`);
  } else {
    lines.push(result.skippedReason || "No time entries created.");
  }

  if (result.entriesSkipped.length > 0) {
    lines.push("");
    lines.push("| Skipped | Reason |");
    lines.push("| --- | --- |");
    for (const skipped of result.entriesSkipped) {
      lines.push(`| ${skipped.mode || "-"} | ${skipped.reason} |`);
    }
  }

  lines.push("");
  return lines.join("\n");
}
