import type {
  ActionContext,
  ActionInputs,
  CreatedEntry,
  GitHubComments,
  KeitoClient,
  Mode,
  RunResult,
  SkippedEntry,
  TimeEntryCandidate
} from "./types";
import type { RepoConfig } from "./config/file";
import { buildActivityCandidates } from "./modes/activity";
import { buildCommandCandidate } from "./modes/commands";
import { buildLabelCandidates } from "./modes/labels";
import { findExistingEntry } from "./util/dedupe";
import { formatHours } from "./util/duration";
import { KeitoApiError } from "./keito/client";

export interface RunDeps {
  client: KeitoClient;
  comments: GitHubComments;
  warn?: (message: string) => void;
}

export async function runAction(
  context: ActionContext,
  inputs: ActionInputs,
  config: RepoConfig,
  deps: RunDeps
): Promise<RunResult> {
  const candidates = buildCandidates(context, inputs, config);
  const result: RunResult = {
    entriesCreated: [],
    entriesSkipped: [],
    totalHours: 0,
    mode: inputs.mode
  };

  if (candidates.length === 0) {
    result.skippedReason = skippedReasonFor(context, inputs.mode);
    result.entriesSkipped.push({ reason: result.skippedReason });
    return result;
  }

  for (const candidate of candidates) {
    const processed = await processCandidateWithFailureHandling(candidate, inputs, deps);
    if ("id" in processed) {
      result.entriesCreated.push(processed);
      result.totalHours = Number((result.totalHours + processed.hours).toFixed(4));
      await afterSuccessfulCreate(candidate, processed, inputs, deps);
    } else {
      result.entriesSkipped.push(processed);
    }
  }

  if (result.entriesCreated.length === 0 && !result.skippedReason) {
    result.skippedReason = result.entriesSkipped[0]?.reason || "No time entries created.";
  }

  return result;
}

async function processCandidateWithFailureHandling(
  candidate: TimeEntryCandidate,
  inputs: ActionInputs,
  deps: RunDeps
): Promise<CreatedEntry | SkippedEntry> {
  try {
    return await processCandidate(candidate, inputs, deps);
  } catch (error) {
    await afterFailedCreate(candidate, error, inputs, deps);
    if (inputs.failOnError) {
      throw error;
    }

    return {
      reason: error instanceof Error ? error.message : String(error),
      dedupeKey: candidate.dedupeKey,
      mode: candidate.mode,
      event: candidate.event
    };
  }
}

export function buildCandidates(
  context: ActionContext,
  inputs: ActionInputs,
  config: RepoConfig
): TimeEntryCandidate[] {
  if (inputs.mode === "labels") {
    return buildLabelCandidates(context, inputs, config);
  }

  if (inputs.mode === "commands") {
    const command = buildCommandCandidate(context, inputs, config);
    return command ? [command] : [];
  }

  if (inputs.mode === "activity") {
    return buildActivityCandidates(context, inputs, config);
  }

  const command = buildCommandCandidate(context, inputs, config);
  if (command) {
    return [command];
  }

  const labels = buildLabelCandidates(context, inputs, config);
  if (labels.length > 0) {
    return labels;
  }

  return buildActivityCandidates(context, inputs, config);
}

async function processCandidate(
  candidate: TimeEntryCandidate,
  inputs: ActionInputs,
  deps: RunDeps
): Promise<CreatedEntry | SkippedEntry> {
  if (!candidate.projectId || !candidate.taskId) {
    throw new Error("Candidate is missing resolved project or task ID.");
  }

  if (inputs.dryRun) {
    return {
      reason: "dry-run",
      dedupeKey: candidate.dedupeKey,
      mode: candidate.mode,
      event: candidate.event
    };
  }

  const existing = await findExistingEntry(deps.client, candidate);
  if (existing) {
    return {
      reason: `duplicate existing entry ${existing.id}`,
      dedupeKey: candidate.dedupeKey,
      mode: candidate.mode,
      event: candidate.event
    };
  }

  try {
    const created = await deps.client.createTimeEntry({
      project_id: candidate.projectId,
      task_id: candidate.taskId,
      spent_date: candidate.spentDate,
      hours: candidate.hours,
      notes: candidate.notes,
      is_running: false,
      source: candidate.source,
      metadata: candidate.metadata
    });

    return {
      id: created.id,
      hours: created.hours || candidate.hours,
      projectId: candidate.projectId,
      taskId: candidate.taskId,
      notes: candidate.notes,
      htmlUrl: typeof candidate.metadata.html_url === "string" ? candidate.metadata.html_url : undefined
    };
  } catch (error) {
    if (error instanceof KeitoApiError && error.status === 409) {
      return {
        reason: "duplicate conflict",
        dedupeKey: candidate.dedupeKey,
        mode: candidate.mode,
        event: candidate.event
      };
    }
    throw error;
  }
}

async function afterSuccessfulCreate(
  candidate: TimeEntryCandidate,
  created: CreatedEntry,
  inputs: ActionInputs,
  deps: RunDeps
): Promise<void> {
  if (!inputs.confirmInComments) {
    return;
  }

  try {
    if (candidate.mode === "commands") {
      const commentId = commandCommentIdFromCandidate(candidate);
      if (commentId) {
        if (candidate.event === "pull_request_review_comment.created") {
          await deps.comments.createReviewCommentReaction(commentId, "+1");
        } else {
          await deps.comments.createCommentReaction(commentId, "+1");
        }
      }
      return;
    }

    if (candidate.commentIssueNumber) {
      await deps.comments.createIssueComment(
        candidate.commentIssueNumber,
        confirmationBody(candidate, created)
      );
    }
  } catch (error) {
    deps.warn?.(`GitHub confirmation failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function afterFailedCreate(
  candidate: TimeEntryCandidate,
  error: unknown,
  inputs: ActionInputs,
  deps: RunDeps
): Promise<void> {
  if (!inputs.confirmInComments || candidate.mode !== "commands") {
    return;
  }

  const message = error instanceof Error ? error.message : String(error);
  const commentId = commandCommentIdFromCandidate(candidate);

  try {
    if (commentId) {
      if (candidate.event === "pull_request_review_comment.created") {
        await deps.comments.createReviewCommentReaction(commentId, "-1");
      } else {
        await deps.comments.createCommentReaction(commentId, "-1");
      }
    }

    if (candidate.commentIssueNumber) {
      await deps.comments.createIssueComment(
        candidate.commentIssueNumber,
        `Keito could not log this time entry: ${message}`
      );
    }
  } catch (confirmationError) {
    deps.warn?.(
      `GitHub failure confirmation failed: ${
        confirmationError instanceof Error ? confirmationError.message : String(confirmationError)
      }`
    );
  }
}

function commandCommentIdFromCandidate(candidate: TimeEntryCandidate): number | undefined {
  const value = candidate.metadata.comment_id;
  return typeof value === "number" ? value : undefined;
}

function confirmationBody(candidate: TimeEntryCandidate, created: CreatedEntry): string {
  return [
    "Keito logged time for this item.",
    "",
    "| Field | Value |",
    "| --- | --- |",
    `| Entry | \`${created.id}\` |`,
    `| Duration | ${formatHours(created.hours)} |`,
    `| Mode | ${candidate.mode} |`
  ].join("\n");
}

function skippedReasonFor(context: ActionContext, mode: Mode): string {
  if (mode === "auto") {
    return `No Keito time entry matched event '${context.eventName}'.`;
  }
  return `Mode '${mode}' did not match event '${context.eventName}'.`;
}
