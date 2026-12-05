# AGENTS.md — dsh-grok-workflow

This repository is the source of the `dsh-grok-workflow` plugin for DeepSeek
Harness. The GitHub tree tracks **code, tests, build configuration, and user
documentation only**. Local iteration records and design evidence are kept on
the machine, outside Git tracking.

## 1. Session startup

1. Read this file.
2. Read `README.md`; read `docs/ARCHITECTURE.md`, `docs/ACCEPTANCE.md`, and
   `docs/LOCAL-TESTING.md` when the task touches design, behavior, or
   verification.
3. Run `git status --short --branch`, inspect the latest commits, and check the
   GitHub Issues/PRs relevant to the task.
4. Compare the documentation with the actual code and test output. Documentation
   never overrides observed reality.

## 2. Local development memory

- `.rsi/` (iteration records, evidence, screenshots, session logs) and
  `docs/knowledge/` (design notes, decisions, validation history) are **local
  only**. Both are gitignored. Never `git add -f` them, and never delete them as
  part of a code change; they are archived outside the repository.
- Durable evidence belongs in `.rsi/evidence/` or `docs/knowledge/`. Everything
  else is scratch: write it under `.tmp/` (gitignored) and delete it before
  ending the session.
- A test must not read from `.rsi/` or `docs/knowledge/` directly, because a
  clean clone does not contain them. Keep the minimal bytes it needs under
  `test/fixtures/` and point the test there.

## 3. Status vocabulary

Use these labels in reports and issue comments:

- `CONFIRMED` — directly observed in source, a real command, or a real test.
- `HYPOTHESIS` — plausible but not yet verified.
- `NOT_RUN` — intentionally not executed.
- `BLOCKED` — cannot proceed without an external capability or decision.

Never write a claim as confirmed when only reasoning or a plan supports it.

## 4. Verification

- Every reported test result names the exact command, environment, and result.
- A command that was not executed is `NOT_RUN`; a command that could not run is
  `BLOCKED` with the error.
- Unit tests are deterministic and need no online model.
- Mock only expensive or nondeterministic boundaries (a model, a network). Keep
  the registry, Loader, and plugin lifecycle real wherever the test claims to
  cover them.
- A child's self-report is not verification. Inspect evidence, files, commands,
  or independent sources.
- Before calling a change done, copy the live profile into an isolated home
  (`DSH_HOME=<scratch>`, never the live `~/.dsh`), install the built plugin
  there, and run one real workflow end to end with a live model. Never write the
  live home or restart the running instance for this; delete the scratch home
  afterwards.
- Before ending a session, `git status --short` must show no test leftovers: no
  `*.log`, `*.tgz`, `*.bak`, `*.orig`, `*~`, harness HTML/PNG, or one-claim
  copies. Durable evidence goes to the local memory trees; everything else is
  deleted, not committed.

## 5. Architecture invariants

- This plugin is an external bundle. It must not fork or reimplement the agent
  loop, and must not modify the core repository. Use documented extension points
  only.
- The primary execution path is a workflow script executed by the workflow
  engine; child work is created through the engine's `agent()` hook, which uses
  the subagent capability.
- Concurrency is bounded per run: default 10, hard maximum 100. Retries are
  bounded: default 1, hard maximum 3. No unbounded loops.
- Verification is independent from execution and validates evidence per
  acceptance criterion.
- Plugin unload cancels or disposes active workflow runs and releases all
  registrations. No ownerless background work.
- Keep the plugin inert when its bundle row is not mounted.

## 6. Execution safety

- Never write secrets (keys, tokens, passwords, `.env` contents, private keys,
  unredacted credentials) into source, tests, docs, issues, commits, logs, or
  reports.
- Do not read or print credentials unless a task strictly requires a boolean
  presence check. Never echo their values.
- Never bypass approval, sandbox, permission, or tool-policy controls.
- Never restart, reload, kill, or otherwise disrupt a running DSH instance.
  Verify in a new profile, on a new port, in a new instance.
- Do not publish to npm, create releases, or change repository visibility
  without explicit operator authorization.
- Do not force-push, rewrite shared history, or push over an unknown remote.
  Inspect the remote first.
- One task, one branch. Check `git branch -a` before opening a branch. Delete a
  branch within 24 hours after its PR merges.

## 7. Releases

- On an explicit release request, run the full flow without stopping to ask:
  `npm run ci` (must exit 0) → create annotated tag `vX.Y.Z` on the release
  commit → push `main` → push the tag → watch the remote Release run until
  success.
- Never skip the CI gate, never push a tag before CI passes locally, and never
  leave a pushed tag unwatched.
- Record each user-visible change under `[Unreleased]` in `CHANGELOG.md`, in both
  English and Simplified Chinese.
- Bump `package.json` and `package-lock.json` together when preparing a release,
  and update the matching changelog section.
- Use version tags in the form `vMAJOR.MINOR.PATCH`. Publish only from a merged
  `main` commit after CI passes.
- The Release workflow validates the tag against `package.json`, runs the tests,
  verifies committed `lib/` artifacts, requires matching changelog notes, and
  only then creates a GitHub Release.
- Never move or overwrite a published tag. Never commit credentials or private
  runtime data.

## 8. Commit and PR hygiene

- Keep the remote tree code-only: no caches, logs, screenshots, session dumps,
  or generated evidence.
- Run `npm run build` and commit `lib/` together with the `src/` change it came
  from; `npm run verify:lib` must pass.
- Use PRs for reviewable code. Describe the change, the commands run, and their
  results in the PR body.
- Do not leave a branch or a worktree behind after its PR merges.

## 9. Talking to the operator

- The operator is not a programmer. Use plain everyday language: conclusion
  first, one or two sentences of why, then whether it matters and whether
  anything needs doing.
- No code details: no file paths, line numbers, function names, raw error text,
  or implementation internals. Translate any unavoidable technical term into
  plain words first.
- Use everyday analogies, never jargon.
- Answer yes/no questions with "yes" or "no" first, then explain. Never circle.
- Every user-facing message — a report, a verdict, a confirmation, a failure
  note — must pass this plain-language gate: a non-programmer can read it and
  act on it without having to ask what it means.
