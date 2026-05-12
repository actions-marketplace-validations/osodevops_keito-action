import { describe, expect, it, vi } from "vitest";
import { HttpKeitoClient } from "../src/keito/client";

describe("HttpKeitoClient", () => {
  it("posts time entries using the v2 API contract", async () => {
    const fetchFn = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => {
      return new Response(JSON.stringify({ id: "te_123", hours: 1.5 }), { status: 201 });
    }) as unknown as typeof fetch;

    const client = new HttpKeitoClient({
      apiKey: "kto_test",
      accountId: "co_test",
      apiBaseUrl: "https://app.keito.ai/",
      version: "0.1.0",
      fetchFn
    });

    const entry = await client.createTimeEntry({
      project_id: "prj_1",
      task_id: "tsk_1",
      spent_date: "2026-05-12",
      hours: 1.5,
      is_running: false,
      source: "api",
      metadata: { integration: "github_action" }
    });

    expect(entry.id).toBe("te_123");
    expect(fetchFn).toHaveBeenCalledWith(
      "https://app.keito.ai/api/v2/time_entries",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          authorization: "Bearer kto_test",
          "keito-account-id": "co_test",
          "user-agent": "keito-github-action/0.1.0"
        })
      })
    );
  });
});
