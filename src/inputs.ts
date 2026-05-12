import * as core from "@actions/core";
import type { ActionInputs, Mode } from "./types";

const MODES = new Set<Mode>(["labels", "commands", "activity", "auto"]);

export function parseBooleanInput(name: string, value: string): boolean {
  const normalized = value.trim().toLowerCase();
  if (["true", "1", "yes", "y", "on"].includes(normalized)) {
    return true;
  }
  if (["false", "0", "no", "n", "off", ""].includes(normalized)) {
    return false;
  }
  throw new Error(`Input '${name}' must be true or false.`);
}

export function parseNumberInput(name: string, value: string, min: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min) {
    throw new Error(`Input '${name}' must be a number greater than or equal to ${min}.`);
  }
  return parsed;
}

export function parseMode(value: string): Mode {
  const normalized = value.trim().toLowerCase() as Mode;
  if (!MODES.has(normalized)) {
    throw new Error("Input 'mode' must be one of labels, commands, activity, or auto.");
  }
  return normalized;
}

export function parseCommandPrefixes(value: string): string[] {
  const prefixes = value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  if (prefixes.length === 0) {
    throw new Error("Input 'command-prefixes' must include at least one command.");
  }

  for (const prefix of prefixes) {
    if (!prefix.startsWith("/")) {
      throw new Error(`Command prefix '${prefix}' must start with '/'.`);
    }
  }

  return prefixes;
}

export function getActionInputs(): ActionInputs {
  const apiKey = core.getInput("api-key", { required: true });
  core.setSecret(apiKey);

  const accountId = optionalInput("account-id");
  const apiBaseUrl = core.getInput("api-base-url") || "https://app.keito.ai";

  try {
    new URL(apiBaseUrl);
  } catch {
    throw new Error("Input 'api-base-url' must be a valid URL.");
  }

  const githubToken = core.getInput("github-token");
  if (githubToken) {
    core.setSecret(githubToken);
  }

  return {
    apiKey,
    accountId,
    projectId: optionalInput("project-id"),
    taskId: optionalInput("task-id"),
    mode: parseMode(core.getInput("mode") || "auto"),
    configPath: core.getInput("config-path") || ".keito/config.yml",
    labelPrefix: core.getInput("label-prefix") || "time:",
    commandPrefixes: parseCommandPrefixes(core.getInput("command-prefixes") || "/time,/t,/log,/keito"),
    defaultDayHours: parseNumberInput("default-day-hours", core.getInput("default-day-hours") || "8", 0),
    confirmInComments: parseBooleanInput(
      "confirm-in-comments",
      core.getInput("confirm-in-comments") || "true"
    ),
    draft: parseBooleanInput("draft", core.getInput("draft") || "false"),
    apiBaseUrl,
    githubToken: githubToken || undefined,
    dryRun: parseBooleanInput("dry-run", core.getInput("dry-run") || "false"),
    failOnError: parseBooleanInput("fail-on-error", core.getInput("fail-on-error") || "false"),
    debug: parseBooleanInput("debug", core.getInput("debug") || "false")
  };
}

function optionalInput(name: string): string | undefined {
  const value = core.getInput(name);
  return value.trim() ? value.trim() : undefined;
}
