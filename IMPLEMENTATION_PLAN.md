# Keito GitHub Action Implementation Plan

Source PRD: `/Users/sionsmith/Downloads/keito-github-action-prd.md`

Current repository: `git@github.com:osodevops/keito-action.git`

Related shipped work:
- `keito-cli`: released, production API client is the source of truth for auth and time-entry payloads.
- `keito-skill`: released, uses repo-local `.keito/config.yml` for project/task mapping and logs `source=agent`.

## Planning Corrections

The PRD is directionally right, but implementation should track the released CLI and current GitHub Actions platform.

1. Use the production v2 API contract from `keito-cli`, not the older v1 examples in the PRD.
   - Default API base URL: `https://app.keito.ai`
   - Time entries endpoint: `POST /api/v2/time_entries`
   - Auth headers: `Authorization: Bearer <api-key>` and `Keito-Account-Id: <account-id>`
   - Request body requires `project_id`, `task_id`, `spent_date`, `is_running`, and normally `hours`.

2. Use `runs.using: node24` for the action runtime.
   - GitHub currently supports `node20` and `node24`, but GitHub announced Node 20 deprecation for Actions runners, with Node 24 becoming the default on 2026-06-02.

3. Resolve the Keito account ID from `account-id`, `account_id`, or `workspace_id`.
   - The CLI requires the account/company ID and sends it as `Keito-Account-Id`.
   - The released skill writes `workspace_id`, so the action accepts that field for config compatibility.

4. Reuse the existing `.keito/config.yml` shape where possible.
   - The shipped skill config already stores `workspace_id`, `client_id`, `project_id`, `task_id`, and metadata.
   - The action can extend that shape with `rules`, but should not invent a separate incompatible format.

5. Decide repository and usage slug before public docs.
   - Current remote implies `osodevops/keito-action@v1`.
   - PRD examples mention `oso-sh/keito-time-track@v1` and `keito-ai/keito-time-track@v1`.
   - This must be resolved before Marketplace publication, README examples, and release automation.

## Proposed V1 Scope

Ship this in three implementation slices, but keep the architecture ready for all PRD modes.

### Alpha: Labels Mode

Goal: create billable time entries from `time:` labels on closed issues and merged pull requests.

Events:
- `issues.closed`
- `pull_request.closed`, only when `merged === true`

Behavior:
- Parse labels matching `label-prefix`, default `time:`.
- Support `15m`, `30m`, `1h`, `2h`, `4h`, `1d`, and compound values like `1h30m`.
- Resolve project/task from inputs first, then `.keito/config.yml`.
- Create one completed time entry per matched event.
- Add metadata for integration, mode, repo, issue/PR number, URL, author, event name, label, and `dedupe_key`.
- Support `dry-run`.
- Write outputs and a GitHub Step Summary.
- Optionally post a confirmation comment.

Acceptance:
- No time entry is created when no matching label exists.
- Invalid duration fails as an action input/event validation error.
- `dry-run: true` never calls Keito.
- API key is masked and never logged.
- Re-running the same event does not duplicate an entry when an existing entry with the same `dedupe_key` can be found.

### Beta: Commands Mode

Goal: create time entries from slash comments on issues and PRs.

Events:
- `issue_comment.created`
- `pull_request_review_comment.created`

Behavior:
- Parse `/time <duration> <notes>`.
- Support aliases `/t`, `/log`, `/keito`.
- Support optional project override syntax, initially by project ID: `/time 45m prj_123 Fixed OAuth`.
- React with success/failure when `github-token` is available.
- Reply with an actionable error for invalid duration, missing project/task, or API failure.

Acceptance:
- Comments not starting with a configured command are ignored.
- Bot comments are ignored unless `allow-bots: true`.
- Success and failure reactions are best-effort and never mask the Keito API result.

### Public V1: Conservative Activity Mode

Goal: support PR/review/push activity without creating untrusted invoice-ready hours.

Events:
- `pull_request.closed`, only when merged
- `pull_request_review.submitted`
- `push`

Behavior:
- Default `draft: true` for activity mode, represented as `metadata.draft: true` until the API has a first-class draft field.
- PR merge estimate: `min(pr-lifetime-hours, max-activity-hours)`, with a default cap.
- Review estimate: default `0.25` hours.
- Push estimate: default `0.17` hours per commit, capped daily.
- Require either `project-id`/`task-id` inputs or a valid `.keito/config.yml`; activity mode should not guess billing targets.
- Include transparent source metadata and summary output so users can audit generated entries.

Acceptance:
- Activity entries are visibly marked as draft in metadata.
- Push mode skips the default branch unless explicitly enabled.
- Merge commits and bot commits are configurable and skipped by default.
- Commit trailer parsing can tag agent-originated work with `source=agent` only when there is a clear configured match.

## Action Interface

Initial `action.yml` should expose:

```yaml
inputs:
  api-key:
    required: true
  account-id:
    required: false
  project-id:
    required: false
  task-id:
    required: false
  mode:
    required: false
    default: auto
  config-path:
    required: false
    default: .keito/config.yml
  label-prefix:
    required: false
    default: "time:"
  command-prefixes:
    required: false
    default: "/time,/t,/log,/keito"
  default-day-hours:
    required: false
    default: "8"
  confirm-in-comments:
    required: false
    default: "true"
  draft:
    required: false
    default: "false"
  api-base-url:
    required: false
    default: "https://app.keito.ai"
  github-token:
    required: false
    default: "${{ github.token }}"
  dry-run:
    required: false
    default: "false"
  fail-on-error:
    required: false
    default: "false"
  debug:
    required: false
    default: "false"
```

Outputs:
- `entries-created`: JSON array of created entry IDs.
- `entries-skipped`: JSON array of skipped event/dedupe records.
- `total-hours`: decimal string.
- `mode`: resolved mode.
- `skipped-reason`: populated when no entry is created.

Recommended workflow permissions:

```yaml
permissions:
  contents: read
  issues: write
  pull-requests: write
```

For no-comment workflows, document the narrower form:

```yaml
permissions:
  contents: read
  issues: read
  pull-requests: read
```

## Repository Structure

```text
.
├── action.yml
├── README.md
├── SECURITY.md
├── CONTRIBUTING.md
├── LICENSE
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── src/
│   ├── index.ts
│   ├── inputs.ts
│   ├── github/
│   │   ├── context.ts
│   │   └── comments.ts
│   ├── keito/
│   │   ├── client.ts
│   │   └── types.ts
│   ├── modes/
│   │   ├── labels.ts
│   │   ├── commands.ts
│   │   └── activity.ts
│   ├── config/
│   │   ├── file.ts
│   │   └── resolve.ts
│   └── util/
│       ├── duration.ts
│       ├── dedupe.ts
│       ├── errors.ts
│       └── summary.ts
├── test/
│   ├── fixtures/
│   ├── duration.test.ts
│   ├── labels.test.ts
│   ├── commands.test.ts
│   ├── activity.test.ts
│   ├── config.test.ts
│   └── client.test.ts
├── examples/
│   ├── labels-only.yml
│   ├── commands.yml
│   ├── activity-draft.yml
│   └── monorepo.yml
└── dist/
    └── index.js
```

## Implementation Tasks

1. Scaffold TypeScript action.
   - Add `action.yml`, package metadata, TypeScript, Vitest, ESLint/Prettier if desired, and `@vercel/ncc` bundling.
   - Commit bundled `dist/index.js` for releases.

2. Build core input and runtime layer.
   - Parse booleans/numbers strictly.
   - Validate `mode`, URL, duration config, and required IDs.
   - Mask `api-key` immediately with `core.setSecret`.
   - Implement soft-fail default and `fail-on-error`.

3. Build Keito v2 client.
   - Mirror CLI headers and endpoint paths.
   - Add `User-Agent: keito-github-action/<version>`.
   - Implement retries for network/5xx/429 with jitter.
   - Support `getMe`, `listProjects`, `listTasks`, `listTimeEntries`, `createTimeEntry`.

4. Build config resolver.
   - Load YAML from `config-path` if present.
   - Support existing skill fields: `workspace_id`, `project_id`, `task_id`, and `metadata`.
   - Add action-only `rules` for label, branch, and path matching.
   - Resolution precedence: command override, label/config rule, explicit action input, config default.

5. Build duration parser.
   - Accept minutes, hours, days, decimals, and compact compound durations.
   - Reject ambiguous text.
   - Unit test edge cases and rounding.

6. Build dedupe layer.
   - Compute deterministic keys from repo, event, issue/PR/comment/review/commit IDs.
   - Query existing same-day entries by `source` and date, then inspect returned metadata for matching `dedupe_key`.
   - Treat server-side duplicate/conflict responses as successful skips once the API supports unique dedupe keys.

7. Implement labels mode.
   - Extract event context.
   - Parse matching labels.
   - Create entries.
   - Emit outputs, summary, and optional comment.

8. Implement commands mode.
   - Parse comments.
   - Ignore non-command comments and bot comments by default.
   - Create entries against issue/PR context.
   - React/reply through Octokit when permissions allow.

9. Implement activity mode.
   - Add conservative estimators and caps.
   - Require explicit project/task mapping.
   - Default to `metadata.draft: true`.
   - Add commit trailer parser for configured agent detection.

10. Add examples and README.
    - 60-second install path.
    - Required secrets/vars.
    - Mode examples.
    - Permissions matrix.
    - Troubleshooting.
    - Security notes.

11. Add CI and release automation.
    - Keep automated CI outside this Marketplace action repository, or run
      checks manually before release.
    - Verify `dist/index.js` is up to date.
    - Do not add `.github/workflows/*`; GitHub Marketplace requires action
      repositories to contain no workflow files.
    - Make the repository public and accept the GitHub Marketplace Developer
      Agreement before publishing the first release.
    - Release with semver tags and move `v1`.

12. Prepare Marketplace launch.
    - Confirm public repo slug and action `name`.
    - Verify GitHub Marketplace requirements against the chosen repo layout.
    - Draft release notes with build hash and checks.
    - Publish docs page and update the existing GitHub time-tracking blog CTA.

## API Gaps To Confirm

1. Can `POST /api/v2/time_entries` accept arbitrary `metadata.integration`, `metadata.mode`, and `metadata.dedupe_key` today?
2. Is metadata size capped, and is the cap still 4 KB?
3. Is `task_id` always required? The CLI model requires it; the PRD treats task as optional.
4. Can API keys be scoped narrowly for time-entry creation?
5. Is there or should there be server-side uniqueness for `metadata.dedupe_key`?
6. Should drafts be first-class API state, or is `metadata.draft: true` enough for v1?
7. Can `/api/v2/users/me` ever be called without `Keito-Account-Id` to discover account/company ID?

## Test Plan

Unit tests:
- Input parsing.
- Duration parsing.
- Config loading and precedence.
- Dedupe key generation.
- Mode event extraction.
- Metadata trimming.

HTTP tests:
- Successful create.
- 401/403 auth error.
- 404 project/task error.
- 409 duplicate once supported.
- 429 retry.
- 5xx retry.
- Network timeout.

Action-level tests:
- Run bundled action with fixture event payloads and mocked Keito API.
- Verify outputs and `$GITHUB_STEP_SUMMARY`.
- Verify no API key appears in logs.
- Verify comment/reaction calls use least needed token permissions.

Manual dogfood:
- Labels mode on this repo.
- Commands mode on a test issue.
- Activity mode in `dry-run` first, then draft-only.
- Re-run the same workflow to validate dedupe.

## Milestones

### M0: Sign-Off

Duration: 0.5-1 day

Decisions:
- Final repo slug and Marketplace action name.
- Whether `account-id` is required in v1.
- Public v1 mode set: labels only, labels+commands, or all three.
- Dedupe API expectation.

### M1: Scaffold And Labels Alpha

Duration: 2-3 days

Deliverables:
- TypeScript action scaffolding.
- Keito v2 client.
- Labels mode.
- README quickstart.
- Tests for core parser/client/mode logic.

### M2: Commands Beta

Duration: 2-3 days

Deliverables:
- Slash command parser.
- GitHub comment/reaction integration.
- Command-mode examples.
- Permission docs.

### M3: Activity Draft Mode

Duration: 3-5 days

Deliverables:
- PR/review/push estimators.
- Config rules for project/task mapping.
- Draft metadata support.
- Agent trailer detection.

### M4: Release Hardening

Duration: 2-4 days

Deliverables:
- Bundled `dist/index.js`.
- Manual or external CI/release checklist.
- Security docs.
- Marketplace-ready README.
- Dogfood workflow and launch checklist.

## Recommended First Build

Start with M1 only: a Node 24 TypeScript action that ships labels mode against the v2 API.

That creates the shortest path to a working Marketplace artifact, validates auth and time-entry creation with the released Keito backend, and avoids activity-mode trust problems until the action has real dogfood data.
