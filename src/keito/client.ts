import type { CreateTimeEntryRequest, KeitoClient, KeitoTimeEntry } from "../types";

interface TimeEntriesResponse {
  time_entries?: KeitoTimeEntry[];
}

interface ClientOptions {
  apiKey: string;
  accountId: string;
  apiBaseUrl: string;
  version: string;
  fetchFn?: typeof fetch;
}

export class HttpKeitoClient implements KeitoClient {
  private readonly apiKey: string;
  private readonly accountId: string;
  private readonly apiBaseUrl: string;
  private readonly version: string;
  private readonly fetchFn: typeof fetch;

  constructor(options: ClientOptions) {
    this.apiKey = options.apiKey;
    this.accountId = options.accountId;
    this.apiBaseUrl = options.apiBaseUrl.replace(/\/+$/, "");
    this.version = options.version;
    this.fetchFn = options.fetchFn || fetch;
  }

  async listTimeEntries(params: URLSearchParams): Promise<KeitoTimeEntry[]> {
    if (!params.has("per_page")) {
      params.set("per_page", "200");
    }
    const response = await this.request<TimeEntriesResponse>("GET", `/api/v2/time_entries?${params}`);
    return response.time_entries || [];
  }

  async createTimeEntry(request: CreateTimeEntryRequest): Promise<KeitoTimeEntry> {
    return this.request<KeitoTimeEntry>("POST", "/api/v2/time_entries", request);
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const maxAttempts = 4;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const response = await this.fetchFn(`${this.apiBaseUrl}${path}`, {
          method,
          headers: {
            authorization: `Bearer ${this.apiKey}`,
            "content-type": "application/json",
            "keito-account-id": this.accountId,
            "user-agent": `keito-github-action/${this.version}`
          },
          body: body === undefined ? undefined : JSON.stringify(body)
        });

        if (response.ok) {
          return (await response.json()) as T;
        }

        const text = await safeText(response);
        if (shouldRetryStatus(response.status) && attempt < maxAttempts) {
          await sleep(backoffMs(attempt));
          continue;
        }

        throw new KeitoApiError(response.status, messageForStatus(response.status, text), text);
      } catch (error) {
        lastError = error;
        if (error instanceof KeitoApiError || attempt === maxAttempts) {
          throw error;
        }
        await sleep(backoffMs(attempt));
      }
    }

    throw lastError instanceof Error ? lastError : new Error("Keito request failed.");
  }
}

export class KeitoApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly responseBody: string
  ) {
    super(message);
    this.name = "KeitoApiError";
  }
}

function shouldRetryStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

function messageForStatus(status: number, body: string): string {
  if (status === 401 || status === 403) {
    return "Keito authentication failed. Check api-key and account-id.";
  }
  if (status === 404) {
    return "Keito project, task, or endpoint was not found.";
  }
  if (status === 409) {
    return "Keito reported a duplicate or conflicting time entry.";
  }
  if (status === 429) {
    return "Keito rate limit reached. The action retried and then gave up.";
  }
  return body.trim() || `Keito API request failed with status ${status}.`;
}

async function safeText(response: Response): Promise<string> {
  try {
    return await response.text();
  } catch {
    return "";
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function backoffMs(attempt: number): number {
  const base = 250 * 2 ** (attempt - 1);
  const jitter = Math.floor(Math.random() * 100);
  return base + jitter;
}
