import * as github from "@actions/github";
import type { ActionContext } from "../types";

export function getActionContext(): ActionContext {
  return {
    eventName: github.context.eventName,
    payload: github.context.payload as Record<string, unknown>,
    repo: github.context.repo,
    actor: github.context.actor,
    sha: github.context.sha,
    ref: github.context.ref,
    runId: github.context.runId ? String(github.context.runId) : undefined,
    serverUrl: process.env.GITHUB_SERVER_URL || "https://github.com"
  };
}

export function repoFullName(context: ActionContext): string {
  return `${context.repo.owner}/${context.repo.repo}`;
}
