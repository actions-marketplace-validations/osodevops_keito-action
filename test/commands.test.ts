import { describe, expect, it } from "vitest";
import { buildCommandCandidate, parseTimeCommand } from "../src/modes/commands";
import { baseContext, baseInputs } from "./helpers";

describe("commands mode", () => {
  it("parses slash commands with project and task overrides", () => {
    const parsed = parseTimeCommand("/time 45m prj_acme tsk_dev Fixed OAuth", ["/time"], 8);
    expect(parsed).toMatchObject({
      prefix: "/time",
      durationToken: "45m",
      hours: 0.75,
      projectOverride: "prj_acme",
      taskOverride: "tsk_dev",
      notes: "Fixed OAuth"
    });
  });

  it("builds a candidate from an issue comment", () => {
    const context = baseContext({
      eventName: "issue_comment",
      payload: {
        action: "created",
        issue: {
          number: 7,
          title: "Implement billing",
          html_url: "https://github.com/osodevops/keito-action/issues/7"
        },
        comment: {
          id: 99,
          body: "/t 30m Added tests",
          html_url: "https://github.com/osodevops/keito-action/issues/7#issuecomment-99",
          created_at: "2026-05-12T11:00:00Z",
          user: { login: "bear" }
        }
      }
    });

    const candidate = buildCommandCandidate(context, baseInputs(), {});
    expect(candidate?.hours).toBe(0.5);
    expect(candidate?.notes).toBe("Added tests");
    expect(candidate?.metadata).toMatchObject({
      mode: "commands",
      comment_id: 99,
      command: "/t"
    });
  });

  it("ignores non-command comments", () => {
    const context = baseContext({
      eventName: "issue_comment",
      payload: {
        action: "created",
        issue: { number: 7 },
        comment: { id: 99, body: "Looks good" }
      }
    });

    expect(buildCommandCandidate(context, baseInputs(), {})).toBeUndefined();
  });
});
