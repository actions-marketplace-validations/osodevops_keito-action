import type {
  ActionContext,
  ActionInputs,
  CreateTimeEntryRequest,
  GitHubComments,
  KeitoClient,
  KeitoTimeEntry
} from "../src/types";

export function baseInputs(overrides: Partial<ActionInputs> = {}): ActionInputs {
  return {
    apiKey: "kto_test",
    accountId: "co_test",
    projectId: "prj_default",
    taskId: "tsk_default",
    mode: "auto",
    configPath: ".keito/config.yml",
    labelPrefix: "time:",
    commandPrefixes: ["/time", "/t", "/log", "/keito"],
    defaultDayHours: 8,
    confirmInComments: true,
    draft: false,
    apiBaseUrl: "https://app.keito.ai",
    dryRun: false,
    failOnError: false,
    debug: false,
    ...overrides
  };
}

export function baseContext(overrides: Partial<ActionContext> = {}): ActionContext {
  return {
    eventName: "issues",
    payload: {},
    repo: { owner: "osodevops", repo: "keito-action" },
    actor: "bear",
    sha: "abc123",
    ref: "refs/heads/main",
    runId: "123",
    serverUrl: "https://github.com",
    ...overrides
  };
}

export class FakeKeitoClient implements KeitoClient {
  entries: KeitoTimeEntry[] = [];
  created: CreateTimeEntryRequest[] = [];

  constructor(entries: KeitoTimeEntry[] = []) {
    this.entries = entries;
  }

  async listTimeEntries(): Promise<KeitoTimeEntry[]> {
    return this.entries;
  }

  async createTimeEntry(request: CreateTimeEntryRequest): Promise<KeitoTimeEntry> {
    this.created.push(request);
    return {
      id: `te_${this.created.length}`,
      project_id: request.project_id,
      task_id: request.task_id,
      hours: request.hours,
      notes: request.notes,
      source: request.source,
      metadata: request.metadata
    };
  }
}

export class FakeComments implements GitHubComments {
  issueComments: Array<{ issueNumber: number; body: string }> = [];
  issueReactions: Array<{ commentId: number; content: "+1" | "-1" }> = [];
  reviewReactions: Array<{ commentId: number; content: "+1" | "-1" }> = [];

  async createIssueComment(issueNumber: number, body: string): Promise<void> {
    this.issueComments.push({ issueNumber, body });
  }

  async createCommentReaction(commentId: number, content: "+1" | "-1"): Promise<void> {
    this.issueReactions.push({ commentId, content });
  }

  async createReviewCommentReaction(commentId: number, content: "+1" | "-1"): Promise<void> {
    this.reviewReactions.push({ commentId, content });
  }
}
