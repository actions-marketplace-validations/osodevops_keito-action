import { describe, expect, it } from "vitest";
import { buildActivityCandidates } from "../src/modes/activity";
import { baseContext, baseInputs } from "./helpers";

describe("activity mode", () => {
  it("creates a draft PR merge estimate", () => {
    const context = baseContext({
      eventName: "pull_request",
      payload: {
        action: "closed",
        pull_request: {
          number: 10,
          title: "Refactor auth",
          html_url: "https://github.com/osodevops/keito-action/pull/10",
          created_at: "2026-05-12T08:00:00Z",
          merged_at: "2026-05-12T10:00:00Z",
          closed_at: "2026-05-12T10:00:00Z",
          merged: true,
          commits: 3,
          user: { login: "bear" }
        }
      }
    });

    const candidates = buildActivityCandidates(context, baseInputs(), {});
    expect(candidates).toHaveLength(1);
    expect(candidates[0].hours).toBe(2);
    expect(candidates[0].metadata).toMatchObject({
      mode: "activity",
      draft: true,
      estimate_strategy: "pr_lifetime_capped"
    });
  });

  it("skips pushes to the default branch", () => {
    const context = baseContext({
      eventName: "push",
      ref: "refs/heads/main",
      payload: {
        ref: "refs/heads/main",
        repository: { default_branch: "main" },
        commits: [{ id: "c1", message: "Change", author: { username: "bear" } }]
      }
    });

    expect(buildActivityCandidates(context, baseInputs(), {})).toEqual([]);
  });

  it("marks configured trailer matches as agent work", () => {
    const context = baseContext({
      eventName: "push",
      ref: "refs/heads/feature",
      payload: {
        ref: "refs/heads/feature",
        after: "abc123",
        repository: { default_branch: "main" },
        commits: [
          {
            id: "c1",
            message: "Implement feature\n\nCo-Authored-By: Claude Agent",
            author: { username: "bear" },
            modified: ["src/index.ts"]
          }
        ]
      }
    });

    const candidates = buildActivityCandidates(context, baseInputs(), {
      agents: {
        commit_trailers: [
          {
            name: "Co-Authored-By",
            value_regex: "claude",
            source: "agent",
            metadata: { agent_type: "claude-code" }
          }
        ]
      }
    });

    expect(candidates).toHaveLength(1);
    expect(candidates[0].source).toBe("agent");
    expect(candidates[0].metadata).toMatchObject({ agent_type: "claude-code" });
  });
});
