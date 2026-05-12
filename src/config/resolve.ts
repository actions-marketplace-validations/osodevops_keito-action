import * as path from "node:path";
import type { ActionContext, ActionInputs, ResolvedTarget } from "../types";
import type { ConfigRule, RepoConfig } from "./file";

interface ResolveOptions {
  labels?: string[];
  branch?: string;
  changedPaths?: string[];
  projectOverride?: string;
  taskOverride?: string;
}

export function resolveTarget(
  inputs: Pick<ActionInputs, "projectId" | "taskId">,
  config: RepoConfig,
  context: ActionContext,
  options: ResolveOptions = {}
): ResolvedTarget {
  const rule = findMatchingRule(config.rules || [], context, options);

  const projectId =
    options.projectOverride ||
    rule?.project_id ||
    inputs.projectId ||
    config.defaults?.project_id ||
    config.project_id;

  const taskId =
    options.taskOverride || rule?.task_id || inputs.taskId || config.defaults?.task_id || config.task_id;

  if (!projectId) {
    throw new Error("No Keito project ID resolved. Set project-id or .keito/config.yml project_id.");
  }

  if (!taskId) {
    throw new Error("No Keito task ID resolved. Set task-id or .keito/config.yml task_id.");
  }

  return {
    projectId,
    taskId,
    targetSource: rule ? "config-rule" : options.projectOverride || options.taskOverride ? "command" : "default"
  };
}

export function mergeMetadata(
  config: RepoConfig,
  ruleMetadata: Record<string, unknown> | undefined,
  candidateMetadata: Record<string, unknown>
): Record<string, unknown> {
  return {
    ...(config.metadata || {}),
    ...(ruleMetadata || {}),
    ...candidateMetadata
  };
}

export function findMatchingRule(
  rules: ConfigRule[],
  context: ActionContext,
  options: ResolveOptions
): ConfigRule | undefined {
  return rules.find((rule) => ruleMatches(rule, context, options));
}

function ruleMatches(rule: ConfigRule, context: ActionContext, options: ResolveOptions): boolean {
  const match = rule.match;
  if (!match) {
    return false;
  }

  if (match.label) {
    const wanted = Array.isArray(match.label) ? match.label : [match.label];
    const labels = options.labels || [];
    if (!wanted.some((item) => labels.includes(item))) {
      return false;
    }
  }

  if (match.branch) {
    const branch = options.branch || branchFromRef(context.ref);
    if (!branch || !globMatch(match.branch, branch)) {
      return false;
    }
  }

  if (match.paths?.length) {
    const changedPaths = options.changedPaths || [];
    if (!changedPaths.some((changedPath) => match.paths?.some((pattern) => globMatch(pattern, changedPath)))) {
      return false;
    }
  }

  return true;
}

export function branchFromRef(ref: string): string | undefined {
  if (ref.startsWith("refs/heads/")) {
    return ref.slice("refs/heads/".length);
  }
  return ref || undefined;
}

export function globMatch(pattern: string, value: string): boolean {
  const normalizedPattern = pattern.split(path.sep).join("/");
  const normalizedValue = value.split(path.sep).join("/");
  const regex = new RegExp(`^${globToRegex(normalizedPattern)}$`);
  return regex.test(normalizedValue);
}

function globToRegex(pattern: string): string {
  let out = "";
  for (let i = 0; i < pattern.length; i += 1) {
    const char = pattern[i];
    const next = pattern[i + 1];
    if (char === "*" && next === "*") {
      out += ".*";
      i += 1;
    } else if (char === "*") {
      out += "[^/]*";
    } else {
      out += escapeRegExp(char);
    }
  }
  return out;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
