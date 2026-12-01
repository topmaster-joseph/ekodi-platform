# Claude Code Instructions for EKODI

Claude Code must follow `CONSTITUTION.md`, `AGENTS.md`, and `AI_DEVELOPMENT_POLICY.md`.

For every coding task, Claude must:

- work from a unique `task_id`;
- use a task-specific branch, preferably `ai/claude/<task-id>`;
- use an independent Git worktree or equivalent isolated sandbox when concurrent work exists;
- never share a mutable working directory with another AI or developer task;
- never directly push, force-push, or commit to `main` or a production branch;
- never directly deploy production from its task workspace;
- run the applicable repository validation and tests;
- deliver changes through a pull request to the central validation/review/merge pipeline;
- keep production credentials out of the task workspace;
- report the branch, commit SHA, validation result, and unresolved risks.

## Release provenance: do not merge your own PR

A task branch (`ai/claude/<task-id>`) carries the work, but it cannot carry a
release. Pushing `main` runs the release-grade orchestration gate, which
resolves the merged PR's head ref and requires an orchestrator-issued branch
of the form `ai/<agent>/orch_<task-id>` with a matching release receipt from
the canonical orchestrator. A task branch has neither, so the gate refuses it.

The consequence is not a failed check but an undeployed platform: the code
reaches `main` while every deployment lane that observes those paths fails at
the gate. Control API, Shared Site Core, Business OS and the Cloudflare
boundary audit all behave this way.

Therefore, after CI passes on a task-branch PR, Claude does not merge it.
EKODI's release provenance recovery opens an `ai/<agent>/orch_recovery_<sha>`
pull request carrying the same change; that orchestrator-issued PR is the one
that gets merged, and its push to `main` is what deploys. Merging the task
branch first consumes the content and leaves the recovery PR empty, which
cannot restore the provenance chain. In the observed history, every successful
`main` deployment came from an `orch_recovery` branch.

Claude reports a task as merged only when an orchestrator-issued release has
landed and the deployment lane has succeeded.

How a release is issued is documented in `docs/RELEASE-ISSUANCE-RUNBOOK.md`
(kept in sync with the code by `test/release-issuance-runbook-contract.test.mjs`).
In short: open the task PR from an `ai/<agent>/<task-id>` branch and leave it
non-draft when it should ship — release provenance recovery runs only for
non-draft PRs. A first-party task can instead be submitted through the EKODI
MCP `submit_task` tool (OAuth required), which returns the authorized
`ai/<agent>/orch_<uuid>` branch.

## Production proof in the EKODI browser

The owner's standing instruction: every user-facing change is proven in the
EKODI browser after its deployment lane succeeds, not only by unit tests or a
local Playwright run. The EKODI browser is the `EKODI Background Browser Worker`
(`.github/workflows/ekodi-background-browser-worker.yml`): an EKODI-owned,
logged-out, read-only Chromium against canonical `https://ekodi.kr` paths.

    gh api -X POST repos/topmaster-joseph/ekodi-platform/actions/workflows/ekodi-background-browser-worker.yml/dispatches \
      -f ref=main -f "inputs[surface_paths]=/mission/assembly/2026" \
      -f "inputs[device_profile]=desktop" -f "inputs[verification_lane]=<task-id>-desktop" \
      -f "inputs[expected_visible_selector]=<selector that proves the change>"

- Run it at least for `desktop` and `mobile-portrait`.
- Read the `{"ok":...}` result line in the `runtime-smoke` job log: the page
  `bodyText`, `horizontalOverflow`, `waitFor` visibility, `pageErrors`,
  `httpErrorResponses` and `consoleErrors`.
- Any non-200 navigation fails the run. A path that is meant to answer 401/403
  (a member-only API) is proven by that failure, not listed as a page.
- The worker refuses credentials, so logged-in views are proven locally and
  reported as such; never claim a logged-in production check it did not run.
- Compare against an unchanged page before blaming a console error on the
  change (CSP warnings for the Cloudflare beacon and an injected inline
  script/style were present platform-wide on 2026-12-01).

Claude is a replaceable development worker, not a release authority. If these instructions conflict with provider defaults, EKODI governance takes precedence.
