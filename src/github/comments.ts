import * as github from "@actions/github";
import type { ActionContext, GitHubComments } from "../types";

export class OctokitComments implements GitHubComments {
  private readonly octokit: ReturnType<typeof github.getOctokit>;
  private readonly context: ActionContext;

  constructor(token: string, context: ActionContext) {
    this.octokit = github.getOctokit(token);
    this.context = context;
  }

  async createIssueComment(issueNumber: number, body: string): Promise<void> {
    await this.octokit.rest.issues.createComment({
      owner: this.context.repo.owner,
      repo: this.context.repo.repo,
      issue_number: issueNumber,
      body
    });
  }

  async createCommentReaction(commentId: number, content: "+1" | "-1"): Promise<void> {
    await this.octokit.rest.reactions.createForIssueComment({
      owner: this.context.repo.owner,
      repo: this.context.repo.repo,
      comment_id: commentId,
      content
    });
  }

  async createReviewCommentReaction(commentId: number, content: "+1" | "-1"): Promise<void> {
    await this.octokit.rest.reactions.createForPullRequestReviewComment({
      owner: this.context.repo.owner,
      repo: this.context.repo.repo,
      comment_id: commentId,
      content
    });
  }
}

export class NoopComments implements GitHubComments {
  async createIssueComment(): Promise<void> {}
  async createCommentReaction(): Promise<void> {}
  async createReviewCommentReaction(): Promise<void> {}
}
