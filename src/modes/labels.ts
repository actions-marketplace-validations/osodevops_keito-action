import type { ActionContext, ActionInputs, TimeEntryCandidate } from "../types";
import type { RepoConfig } from "../config/file";
import { resolveTarget } from "../config/resolve";
import { dateFromIsoLike } from "../util/dates";
import { makeDedupeKey } from "../util/dedupe";
import { parseDurationToHours } from "../util/duration";
import { trimMetadata } from "../util/metadata";
import {
  arrayField,
  asRecord,
  labelNames,
  loginFromUser,
  numberField,
  stringField,
  booleanField
} from "../util/payload";
import { repoFullName } from "../github/context";

export function buildLabelCandidates(
  context: ActionContext,
  inputs: Pick<ActionInputs, "labelPrefix" | "defaultDayHours" | "projectId" | "taskId" | "draft">,
  config: RepoConfig
): TimeEntryCandidate[] {
  const target = getLabelTargetPayload(context);
  if (!target) {
    return [];
  }

  const labels = labelNames(arrayField(target.item, "labels"));
  const matchingLabels = labels.filter((label) =>
    label.trim().toLowerCase().startsWith(inputs.labelPrefix.toLowerCase())
  );

  if (matchingLabels.length === 0) {
    return [];
  }

  const repo = repoFullName(context);
  const number = numberField(target.item, "number");
  const title = stringField(target.item, "title") || `${target.kind} ${number || ""}`.trim();
  const htmlUrl = stringField(target.item, "html_url");
  const author = loginFromUser(target.item.user);
  const spentDate = dateFromIsoLike(stringField(target.item, "closed_at"));
  const resolved = resolveTarget(inputs, config, context, { labels });

  return matchingLabels.map((label) => {
    const duration = label.slice(inputs.labelPrefix.length).trim();
    const hours = parseDurationToHours(duration, inputs.defaultDayHours);
    const event = `${context.eventName}.closed`;
    const dedupeKey = makeDedupeKey([repo, target.kind, number, event, label]);
    const metadata = trimMetadata({
      ...(config.metadata || {}),
      integration: "github_action",
      mode: "labels",
      draft: inputs.draft || undefined,
      repo,
      issue_number: number,
      html_url: htmlUrl,
      author,
      event,
      label,
      dedupe_key: dedupeKey,
      target_source: resolved.targetSource
    });

    return {
      mode: "labels",
      event,
      hours,
      spentDate,
      notes: [title, htmlUrl].filter(Boolean).join(" - "),
      source: "api",
      projectId: resolved.projectId,
      taskId: resolved.taskId,
      metadata,
      dedupeKey,
      commentIssueNumber: number
    };
  });
}

function getLabelTargetPayload(
  context: ActionContext
): { kind: "issue" | "pull_request"; item: Record<string, unknown> } | undefined {
  const action = stringField(context.payload, "action");
  if (context.eventName === "issues" && action === "closed") {
    const issue = asRecord(context.payload.issue);
    return issue ? { kind: "issue", item: issue } : undefined;
  }

  if (context.eventName === "pull_request" && action === "closed") {
    const pullRequest = asRecord(context.payload.pull_request);
    if (!pullRequest || booleanField(pullRequest, "merged") !== true) {
      return undefined;
    }
    return { kind: "pull_request", item: pullRequest };
  }

  return undefined;
}
