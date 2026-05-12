import type { ActionContext, ActionInputs, TimeEntryCandidate } from "../types";
import type { RepoConfig } from "../config/file";
import { resolveTarget } from "../config/resolve";
import { dateFromIsoLike } from "../util/dates";
import { makeDedupeKey } from "../util/dedupe";
import { parseDurationToHours } from "../util/duration";
import { trimMetadata } from "../util/metadata";
import { asRecord, loginFromUser, numberField, stringField } from "../util/payload";
import { repoFullName } from "../github/context";

export interface ParsedCommand {
  prefix: string;
  durationToken: string;
  hours: number;
  notes?: string;
  projectOverride?: string;
  taskOverride?: string;
}

export function parseTimeCommand(
  body: string,
  prefixes: string[],
  defaultDayHours: number
): ParsedCommand | undefined {
  const firstLine = body.split(/\r?\n/, 1)[0].trim();
  const prefix = prefixes.find((candidate) => firstLine === candidate || firstLine.startsWith(`${candidate} `));
  if (!prefix) {
    return undefined;
  }

  const rest = firstLine.slice(prefix.length).trim();
  if (!rest) {
    throw new Error(`Command '${prefix}' requires a duration.`);
  }

  const [durationToken, ...remaining] = rest.split(/\s+/);
  const hours = parseDurationToHours(durationToken, defaultDayHours);
  let projectOverride: string | undefined;
  let taskOverride: string | undefined;

  while (remaining.length > 0) {
    const token = remaining[0];
    if (/^prj_[a-zA-Z0-9_-]+$/.test(token)) {
      projectOverride = token;
      remaining.shift();
      continue;
    }
    if (/^tsk_[a-zA-Z0-9_-]+$/.test(token)) {
      taskOverride = token;
      remaining.shift();
      continue;
    }
    break;
  }

  const notes = remaining.join(" ").trim() || undefined;
  return {
    prefix,
    durationToken,
    hours,
    notes,
    projectOverride,
    taskOverride
  };
}

export function buildCommandCandidate(
  context: ActionContext,
  inputs: Pick<ActionInputs, "commandPrefixes" | "defaultDayHours" | "projectId" | "taskId" | "draft">,
  config: RepoConfig
): TimeEntryCandidate | undefined {
  const target = getCommandPayload(context);
  if (!target) {
    return undefined;
  }

  const body = stringField(target.comment, "body") || "";
  const parsed = parseTimeCommand(body, inputs.commandPrefixes, inputs.defaultDayHours);
  if (!parsed) {
    return undefined;
  }

  const repo = repoFullName(context);
  const number = numberField(target.subject, "number");
  const title = stringField(target.subject, "title") || `${target.kind} ${number || ""}`.trim();
  const subjectUrl = stringField(target.subject, "html_url");
  const commentUrl = stringField(target.comment, "html_url");
  const commentId = numberField(target.comment, "id");
  const author = loginFromUser(target.comment.user);
  const spentDate = dateFromIsoLike(stringField(target.comment, "created_at"));
  const resolved = resolveTarget(inputs, config, context, {
    projectOverride: parsed.projectOverride,
    taskOverride: parsed.taskOverride
  });
  const event = `${context.eventName}.created`;
  const dedupeKey = makeDedupeKey([repo, target.kind, number, event, commentId]);
  const notes = parsed.notes || [title, subjectUrl].filter(Boolean).join(" - ");
  const metadata = trimMetadata({
    ...(config.metadata || {}),
    integration: "github_action",
    mode: "commands",
    draft: inputs.draft || undefined,
    repo,
    issue_number: number,
    html_url: subjectUrl,
    comment_url: commentUrl,
    comment_id: commentId,
    author,
    event,
    command: parsed.prefix,
    dedupe_key: dedupeKey,
    project_override: parsed.projectOverride,
    task_override: parsed.taskOverride,
    target_source: resolved.targetSource
  });

  return {
    mode: "commands",
    event,
    hours: parsed.hours,
    spentDate,
    notes,
    source: "api",
    projectId: resolved.projectId,
    taskId: resolved.taskId,
    metadata,
    dedupeKey,
    commentIssueNumber: number
  };
}

export function commandCommentId(context: ActionContext): number | undefined {
  const target = getCommandPayload(context);
  return numberField(target?.comment, "id");
}

export function commandIsReviewComment(context: ActionContext): boolean {
  return context.eventName === "pull_request_review_comment";
}

function getCommandPayload(
  context: ActionContext
): { kind: "issue" | "pull_request"; subject: Record<string, unknown>; comment: Record<string, unknown> } | undefined {
  const action = stringField(context.payload, "action");
  if (action !== "created") {
    return undefined;
  }

  if (context.eventName === "issue_comment") {
    const issue = asRecord(context.payload.issue);
    const comment = asRecord(context.payload.comment);
    if (!issue || !comment) {
      return undefined;
    }
    return {
      kind: asRecord(issue.pull_request) ? "pull_request" : "issue",
      subject: issue,
      comment
    };
  }

  if (context.eventName === "pull_request_review_comment") {
    const pullRequest = asRecord(context.payload.pull_request);
    const comment = asRecord(context.payload.comment);
    if (!pullRequest || !comment) {
      return undefined;
    }
    return { kind: "pull_request", subject: pullRequest, comment };
  }

  return undefined;
}
