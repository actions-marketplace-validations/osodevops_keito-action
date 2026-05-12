export type Mode = "labels" | "commands" | "activity" | "auto";
export type EntrySource = "api" | "agent";

export interface ActionInputs {
  apiKey: string;
  accountId?: string;
  projectId?: string;
  taskId?: string;
  mode: Mode;
  configPath: string;
  labelPrefix: string;
  commandPrefixes: string[];
  defaultDayHours: number;
  confirmInComments: boolean;
  draft: boolean;
  apiBaseUrl: string;
  githubToken?: string;
  dryRun: boolean;
  failOnError: boolean;
  debug: boolean;
}

export interface RepoInfo {
  owner: string;
  repo: string;
}

export interface ActionContext {
  eventName: string;
  payload: Record<string, unknown>;
  repo: RepoInfo;
  actor: string;
  sha: string;
  ref: string;
  runId?: string;
  serverUrl: string;
}

export interface ResolvedTarget {
  projectId: string;
  taskId: string;
  targetSource: string;
}

export interface TimeEntryCandidate {
  mode: Exclude<Mode, "auto">;
  event: string;
  hours: number;
  spentDate: string;
  notes: string;
  source: EntrySource;
  projectId?: string;
  taskId?: string;
  metadata: Record<string, unknown>;
  dedupeKey: string;
  commentIssueNumber?: number;
}

export interface CreatedEntry {
  id: string;
  hours: number;
  projectId: string;
  taskId: string;
  notes?: string;
  htmlUrl?: string;
}

export interface SkippedEntry {
  reason: string;
  dedupeKey?: string;
  mode?: string;
  event?: string;
}

export interface RunResult {
  entriesCreated: CreatedEntry[];
  entriesSkipped: SkippedEntry[];
  totalHours: number;
  mode: Mode;
  skippedReason?: string;
}

export interface KeitoTimeEntry {
  id: string;
  project_id?: string;
  task_id?: string;
  hours?: number;
  notes?: string;
  source?: string;
  metadata?: unknown;
}

export interface CreateTimeEntryRequest {
  project_id: string;
  task_id: string;
  spent_date: string;
  hours?: number;
  notes?: string;
  billable?: boolean;
  is_running: boolean;
  started_time?: string;
  ended_time?: string;
  source?: EntrySource;
  metadata?: Record<string, unknown>;
}

export interface KeitoClient {
  listTimeEntries(params: URLSearchParams): Promise<KeitoTimeEntry[]>;
  createTimeEntry(request: CreateTimeEntryRequest): Promise<KeitoTimeEntry>;
}

export interface GitHubComments {
  createIssueComment(issueNumber: number, body: string): Promise<void>;
  createCommentReaction(commentId: number, content: "+1" | "-1"): Promise<void>;
  createReviewCommentReaction(commentId: number, content: "+1" | "-1"): Promise<void>;
}
