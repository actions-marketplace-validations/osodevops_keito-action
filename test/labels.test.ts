import { describe, expect, it } from "vitest";
import { buildLabelCandidates } from "../src/modes/labels";
import { baseContext, baseInputs } from "./helpers";

describe("labels mode", () => {
  it("builds a time entry candidate from closed issue labels", () => {
    const context = baseContext({
      eventName: "issues",
      payload: {
        action: "closed",
        issue: {
          number: 42,
          title: "Fix auth bug",
          html_url: "https://github.com/osodevops/keito-action/issues/42",
          closed_at: "2026-05-12T10:00:00Z",
          user: { login: "bear" },
          labels: [{ name: "time: 1h30m" }, { name: "bug" }]
        }
      }
    });

    const candidates = buildLabelCandidates(context, baseInputs(), {});
    expect(candidates).toHaveLength(1);
    expect(candidates[0].hours).toBe(1.5);
    expect(candidates[0].spentDate).toBe("2026-05-12");
    expect(candidates[0].projectId).toBe("prj_default");
    expect(candidates[0].taskId).toBe("tsk_default");
    expect(candidates[0].metadata).toMatchObject({
      integration: "github_action",
      mode: "labels",
      repo: "osodevops/keito-action",
      issue_number: 42,
      author: "bear"
    });
  });

  it("ignores unmerged pull requests", () => {
    const context = baseContext({
      eventName: "pull_request",
      payload: {
        action: "closed",
        pull_request: {
          number: 5,
          merged: false,
          labels: [{ name: "time: 2h" }]
        }
      }
    });

    expect(buildLabelCandidates(context, baseInputs(), {})).toEqual([]);
  });
});
