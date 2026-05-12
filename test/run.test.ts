import { describe, expect, it } from "vitest";
import { runAction } from "../src/run";
import { baseContext, baseInputs, FakeComments, FakeKeitoClient } from "./helpers";

describe("runAction", () => {
  it("creates a labeled entry and posts a confirmation comment", async () => {
    const context = baseContext({
      eventName: "issues",
      payload: {
        action: "closed",
        issue: {
          number: 42,
          title: "Fix auth bug",
          html_url: "https://github.com/osodevops/keito-action/issues/42",
          closed_at: "2026-05-12T10:00:00Z",
          labels: [{ name: "time: 1h" }]
        }
      }
    });
    const client = new FakeKeitoClient();
    const comments = new FakeComments();

    const result = await runAction(context, baseInputs({ mode: "labels" }), {}, { client, comments });

    expect(result.entriesCreated.map((entry) => entry.id)).toEqual(["te_1"]);
    expect(result.totalHours).toBe(1);
    expect(client.created[0]).toMatchObject({
      project_id: "prj_default",
      task_id: "tsk_default",
      hours: 1,
      source: "api"
    });
    expect(comments.issueComments).toHaveLength(1);
  });

  it("skips duplicate dedupe keys", async () => {
    const metadata = {
      dedupe_key: "osodevops%2Fkeito-action/issue/42/issues.closed/time%3A%201h"
    };
    const context = baseContext({
      eventName: "issues",
      payload: {
        action: "closed",
        issue: {
          number: 42,
          title: "Fix auth bug",
          closed_at: "2026-05-12T10:00:00Z",
          labels: [{ name: "time: 1h" }]
        }
      }
    });
    const client = new FakeKeitoClient([{ id: "te_existing", metadata }]);

    const result = await runAction(context, baseInputs({ mode: "labels" }), {}, {
      client,
      comments: new FakeComments()
    });

    expect(result.entriesCreated).toEqual([]);
    expect(result.entriesSkipped[0].reason).toContain("duplicate");
    expect(client.created).toEqual([]);
  });

  it("does not call Keito in dry-run mode", async () => {
    const context = baseContext({
      eventName: "issue_comment",
      payload: {
        action: "created",
        issue: { number: 1, title: "Task" },
        comment: {
          id: 2,
          body: "/time 15m",
          created_at: "2026-05-12T12:00:00Z"
        }
      }
    });
    const client = new FakeKeitoClient();

    const result = await runAction(context, baseInputs({ dryRun: true, mode: "commands" }), {}, {
      client,
      comments: new FakeComments()
    });

    expect(result.entriesCreated).toEqual([]);
    expect(result.entriesSkipped[0].reason).toBe("dry-run");
    expect(client.created).toEqual([]);
  });
});
