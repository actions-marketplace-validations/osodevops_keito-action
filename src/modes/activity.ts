import type { ActionContext, ActionInputs, EntrySource, TimeEntryCandidate } from "../types";
import type { CommitTrailerRule, RepoConfig } from "../config/file";
import { branchFromRef, resolveTarget } from "../config/resolve";
import { dateFromIsoLike, hoursBetween, todayIsoDate } from "../util/dates";
import { makeDedupeKey } from "../util/dedupe";
import { trimMetadata } from "../util/metadata";
import {
  arrayField,
  asRecord,
  booleanField,
  loginFromUser,
  numberField,
  stringField
} from "../util/payload";
import { repoFullName } from "../github/context";

const REVIEW_HOURS = 0.25;
const PUSH_HOURS_PER_COMMIT = 0.17;
const ACTIVITY_DAILY_CAP_HOURS = 8;

export function buildActivityCandidates(
  context: ActionContext,
  inputs: Pick<ActionInputs, "projectId" | "taskId" | "draft">,
  config: RepoConfig
): TimeEntryCandidate[] {
  if (context.eventName === "pull_request") {
    const candidate = buildPullRequestActivity(context, inputs, config);
    return candidate ? [candidate] : [];
  }

  if (context.eventName === "pull_request_review") {
    const candidate = buildReviewActivity(context, inputs, config);
    return candidate ? [candidate] : [];
  }

  if (context.eventName === "push") {
    const candidate = buildPushActivity(context, inputs, config);
    return candidate ? [candidate] : [];
  }

  return [];
}

function buildPullRequestActivity(
  context: ActionContext,
  inputs: Pick<ActionInputs, "projectId" | "taskId" | "draft">,
  config: RepoConfig
): TimeEntryCandidate | undefined {
  if (stringField(context.payload, "action") !== "closed") {
    return undefined;
  }

  const pullRequest = asRecord(context.payload.pull_request);
  if (!pullRequest || booleanField(pullRequest, "merged") !== true) {
    return undefined;
  }

  const repo = repoFullName(context);
  const number = numberField(pullRequest, "number");
  const title = stringField(pullRequest, "title") || `Pull request ${number || ""}`.trim();
  const htmlUrl = stringField(pullRequest, "html_url");
  const spentDate = dateFromIsoLike(stringField(pullRequest, "closed_at"));
  const lifetimeHours = hoursBetween(
    stringField(pullRequest, "created_at"),
    stringField(pullRequest, "merged_at") || stringField(pullRequest, "closed_at")
  );
  const commitCount = numberField(pullRequest, "commits") || 1;
  const hours = Math.min(lifetimeHours || commitCount * PUSH_HOURS_PER_COMMIT, ACTIVITY_DAILY_CAP_HOURS);
  const resolved = resolveTarget(inputs, config, context);
  const event = "pull_request.merged";
  const dedupeKey = makeDedupeKey([repo, "pull_request", number, event]);
  const metadata = trimMetadata({
    ...(config.metadata || {}),
    integration: "github_action",
    mode: "activity",
    draft: true,
    repo,
    pull_request_number: number,
    html_url: htmlUrl,
    author: loginFromUser(pullRequest.user),
    event,
    commit_count: commitCount,
    estimate_strategy: lifetimeHours ? "pr_lifetime_capped" : "commit_count_default",
    dedupe_key: dedupeKey,
    target_source: resolved.targetSource
  });

  return {
    mode: "activity",
    event,
    hours: normalizeActivityHours(hours),
    spentDate,
    notes: [title, htmlUrl].filter(Boolean).join(" - "),
    source: "api",
    projectId: resolved.projectId,
    taskId: resolved.taskId,
    metadata,
    dedupeKey,
    commentIssueNumber: number
  };
}

function buildReviewActivity(
  context: ActionContext,
  inputs: Pick<ActionInputs, "projectId" | "taskId" | "draft">,
  config: RepoConfig
): TimeEntryCandidate | undefined {
  if (stringField(context.payload, "action") !== "submitted") {
    return undefined;
  }

  const review = asRecord(context.payload.review);
  const pullRequest = asRecord(context.payload.pull_request);
  if (!review || !pullRequest) {
    return undefined;
  }

  const repo = repoFullName(context);
  const reviewId = numberField(review, "id");
  const number = numberField(pullRequest, "number");
  const htmlUrl = stringField(pullRequest, "html_url");
  const title = stringField(pullRequest, "title") || `Pull request ${number || ""}`.trim();
  const resolved = resolveTarget(inputs, config, context);
  const event = "pull_request_review.submitted";
  const dedupeKey = makeDedupeKey([repo, "pull_request_review", reviewId, event]);
  const metadata = trimMetadata({
    ...(config.metadata || {}),
    integration: "github_action",
    mode: "activity",
    draft: true,
    repo,
    pull_request_number: number,
    review_id: reviewId,
    html_url: htmlUrl,
    author: loginFromUser(review.user),
    state: stringField(review, "state"),
    event,
    estimate_strategy: "review_default",
    dedupe_key: dedupeKey,
    target_source: resolved.targetSource
  });

  return {
    mode: "activity",
    event,
    hours: REVIEW_HOURS,
    spentDate: dateFromIsoLike(stringField(review, "submitted_at")),
    notes: [`Review: ${title}`, htmlUrl].filter(Boolean).join(" - "),
    source: "api",
    projectId: resolved.projectId,
    taskId: resolved.taskId,
    metadata,
    dedupeKey,
    commentIssueNumber: number
  };
}

function buildPushActivity(
  context: ActionContext,
  inputs: Pick<ActionInputs, "projectId" | "taskId" | "draft">,
  config: RepoConfig
): TimeEntryCandidate | undefined {
  const repository = asRecord(context.payload.repository);
  const branch = branchFromRef(stringField(context.payload, "ref") || context.ref);
  const defaultBranch = stringField(repository, "default_branch");
  if (branch && defaultBranch && branch === defaultBranch) {
    return undefined;
  }

  const commits = arrayField(context.payload, "commits")
    .map(asRecord)
    .filter((commit): commit is Record<string, unknown> => Boolean(commit))
    .filter((commit) => !isBotCommit(commit));

  if (commits.length === 0) {
    return undefined;
  }

  const repo = repoFullName(context);
  const after = stringField(context.payload, "after") || context.sha;
  const changedPaths = uniqueStrings(
    commits.flatMap((commit) => [
      ...arrayField(commit, "added"),
      ...arrayField(commit, "modified"),
      ...arrayField(commit, "removed")
    ])
  );
  const agentMatch = findAgentMatch(commits, config.agents?.commit_trailers || []);
  const source: EntrySource = agentMatch?.source || "api";
  const resolved = resolveTarget(inputs, config, context, { branch, changedPaths });
  const event = "push.commits";
  const dedupeKey = makeDedupeKey([repo, "push", after, event]);
  const hours = Math.min(commits.length * PUSH_HOURS_PER_COMMIT, ACTIVITY_DAILY_CAP_HOURS);
  const metadata = trimMetadata({
    ...(config.metadata || {}),
    ...(agentMatch?.metadata || {}),
    integration: "github_action",
    mode: "activity",
    draft: true,
    repo,
    branch,
    commit_count: commits.length,
    after,
    event,
    estimate_strategy: "commit_count_default",
    changed_paths: changedPaths.slice(0, 30),
    dedupe_key: dedupeKey,
    target_source: resolved.targetSource
  });

  return {
    mode: "activity",
    event,
    hours: normalizeActivityHours(hours),
    spentDate: todayIsoDate(),
    notes: `Push to ${repo}${branch ? `@${branch}` : ""} (${commits.length} commits)`,
    source,
    projectId: resolved.projectId,
    taskId: resolved.taskId,
    metadata,
    dedupeKey
  };
}

function normalizeActivityHours(hours: number): number {
  return Number(Math.max(hours, 0.01).toFixed(4));
}

function uniqueStrings(values: unknown[]): string[] {
  return [...new Set(values.filter((value): value is string => typeof value === "string"))];
}

function isBotCommit(commit: Record<string, unknown>): boolean {
  const author = asRecord(commit.author);
  const username = stringField(author, "username") || stringField(author, "name") || "";
  return /\[bot]$|bot$/i.test(username);
}

function findAgentMatch(
  commits: Record<string, unknown>[],
  rules: CommitTrailerRule[]
): { source: EntrySource; metadata?: Record<string, unknown> } | undefined {
  for (const commit of commits) {
    const message = stringField(commit, "message") || "";
    for (const rule of rules) {
      const trailer = findTrailer(message, rule.name);
      if (!trailer) {
        continue;
      }
      const regex = new RegExp(rule.value_regex, "i");
      if (regex.test(trailer)) {
        return {
          source: rule.source || "agent",
          metadata: rule.metadata
        };
      }
    }
  }

  return undefined;
}

function findTrailer(message: string, trailerName: string): string | undefined {
  const pattern = new RegExp(`^${escapeRegExp(trailerName)}:\\s*(.+)$`, "im");
  return message.match(pattern)?.[1];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
