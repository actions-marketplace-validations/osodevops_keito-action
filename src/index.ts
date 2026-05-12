import * as core from "@actions/core";
import packageJson from "../package.json";
import { loadRepoConfig } from "./config/file";
import { getActionInputs } from "./inputs";
import { getActionContext } from "./github/context";
import { NoopComments, OctokitComments } from "./github/comments";
import { HttpKeitoClient } from "./keito/client";
import { runAction } from "./run";
import { buildStepSummary } from "./util/summary";

async function main(): Promise<void> {
  let inputs: ReturnType<typeof getActionInputs> | undefined;
  try {
    inputs = getActionInputs();
    const context = getActionContext();
    const config = loadRepoConfig(inputs.configPath);
    const accountId = inputs.accountId || config.account_id || config.workspace_id;

    if (!accountId && !inputs.dryRun) {
      throw new Error(
        "No Keito account ID resolved. Set account-id, account_id, or workspace_id in .keito/config.yml."
      );
    }

    const client = new HttpKeitoClient({
      apiKey: inputs.apiKey,
      accountId: accountId || "dry-run",
      apiBaseUrl: inputs.apiBaseUrl,
      version: packageJson.version
    });

    const comments = inputs.githubToken
      ? new OctokitComments(inputs.githubToken, context)
      : new NoopComments();

    const result = await runAction(context, inputs, config, {
      client,
      comments,
      warn: (message) => core.warning(message)
    });

    core.setOutput("entries-created", JSON.stringify(result.entriesCreated.map((entry) => entry.id)));
    core.setOutput("entries-skipped", JSON.stringify(result.entriesSkipped));
    core.setOutput("total-hours", String(result.totalHours));
    core.setOutput("mode", result.mode);
    core.setOutput("skipped-reason", result.skippedReason || "");

    try {
      await core.summary.addRaw(buildStepSummary(result)).write();
    } catch (summaryError) {
      core.warning(
        `Unable to write step summary: ${
          summaryError instanceof Error ? summaryError.message : String(summaryError)
        }`
      );
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!inputs || inputs.failOnError) {
      core.setFailed(message);
      return;
    }

    core.warning(message);
    core.setOutput("entries-created", "[]");
    core.setOutput("entries-skipped", JSON.stringify([{ reason: message }]));
    core.setOutput("total-hours", "0");
    core.setOutput("mode", inputs.mode);
    core.setOutput("skipped-reason", message);
  }
}

void main();
