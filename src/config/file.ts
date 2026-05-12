import * as fs from "node:fs";
import * as path from "node:path";
import { parse } from "yaml";

export interface ConfigRuleMatch {
  paths?: string[];
  branch?: string;
  label?: string | string[];
}

export interface ConfigRule {
  match?: ConfigRuleMatch;
  project_id?: string;
  task_id?: string;
  metadata?: Record<string, unknown>;
}

export interface CommitTrailerRule {
  name: string;
  value_regex: string;
  source?: "api" | "agent";
  metadata?: Record<string, unknown>;
}

export interface RepoConfig {
  version?: number;
  workspace_id?: string;
  account_id?: string;
  project_id?: string;
  task_id?: string;
  client_id?: string;
  client_name?: string;
  project_name?: string;
  task_name?: string;
  defaults?: {
    project_id?: string;
    task_id?: string;
  };
  rules?: ConfigRule[];
  agents?: {
    commit_trailers?: CommitTrailerRule[];
  };
  metadata?: Record<string, unknown>;
}

export function loadRepoConfig(configPath: string, workspace = process.env.GITHUB_WORKSPACE): RepoConfig {
  const resolved = resolveConfigPath(configPath, workspace);
  if (!fs.existsSync(resolved)) {
    return {};
  }

  const raw = fs.readFileSync(resolved, "utf8");
  const parsed = parse(raw) as unknown;
  if (!parsed || typeof parsed !== "object") {
    throw new Error(`Keito config '${configPath}' must contain a YAML object.`);
  }

  return parsed as RepoConfig;
}

function resolveConfigPath(configPath: string, workspace?: string): string {
  if (path.isAbsolute(configPath)) {
    return configPath;
  }
  return path.resolve(workspace || process.cwd(), configPath);
}
