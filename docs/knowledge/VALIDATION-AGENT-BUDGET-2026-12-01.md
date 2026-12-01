# Validation: workflow engine child-agent budget ceiling

Date: 2026-12-01

## Finding

A run could be rejected before its planner started when the plugin's conservative
`maxTotalAgents` estimate exceeded the PTC workflow engine's per-run limit. The
engine's default ceiling is 1,000 child-agent starts. The estimate is a worst-case
upper bound, not a reservation, but the plugin passed that estimate directly as
the requested engine limit.

## Change

- Keep the existing worst-case estimate, including route fallback, retries,
  verifier/supervisor rescues, synthesis, replanning and configured guardian
  adjudication.
- Clamp the requested limit to the actual workflow engine configuration. The
  default remains 1,000; a deployment configured with a lower ceiling is also
  respected.
- Use the same capped value in both the engine start request and the report's
  `limits.maxTotalAgents`, so the report does not claim a larger allowance than
  the engine received.
- Do not lower task concurrency, retries, or verification requirements as a
  workaround.

## Regression coverage

- A large but valid route configuration produces a theoretical estimate above
  1,000 and is capped to the engine's 1,000 default.
- A lower engine-specific ceiling is propagated to both the engine request and
  the report payload.
- The engine-ceiling reader falls back to 1,000 when no usable engine config is
  available.

## Verification status

- Local typecheck, lint, and Vitest: NOT_RUN in the remote editing environment.
- GitHub Actions: pending on the pull request.
- Real-profile DSH workflow soak: NOT_RUN; no live profile was touched.
