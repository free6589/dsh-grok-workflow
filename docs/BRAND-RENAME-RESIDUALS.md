# Final DSH Workflow brand residual audit

Every Git-tracked path was visited using git ls-files -z. UTF-8 text files were scanned case-insensitively; binary files were recorded separately.

- Git-tracked paths visited: **698**
- Current project-owned residual lines: **0**
- Historical release/soak references retained unchanged: **11**
- Migration-guide references retained for upgrade instructions: **14**
- Binary/non-UTF-8 paths reviewed separately: **5**

## Current project-owned residuals

None. No old project-brand identifier remains in current source, generated lib, tests, current documentation, SVG/configuration files, package metadata, or automation.

## Historical references retained unchanged

- docs/DESIGN-progress-tab.md:675: file:…/dsh-grok-workflow-0.13.38.tgz`（版本读回 `0.13.38`，`sha256(lib/client.js)` = `abaac0e9…` 与工作树逐字相同）、
- docs/DESIGN-progress-tab.md:1663:   装进去的是 `file:….tmp/soak-fork/pack4/dsh-grok-workflow-0.13.53.tgz`（**1 033 214** 字节 / `sha256 b5b7d208…3c46` / 164 文件），
- docs/RELEASING.md:79: [Grok Workflow for DSH v0.2.3](https://github.com/free6589/dsh-workflow/releases/tag/v0.2.3),
- docs/RELEASING.md:80: asset `dsh-grok-workflow-0.2.3.tgz` (175,113 bytes, sha256 `65fd720c…`), Release workflow run
- docs/RELEASING.md:94: [Grok Workflow for DSH v0.2.3](https://github.com/free6589/dsh-workflow/releases/tag/v0.2.3)，
- docs/RELEASING.md:95: 资产 `dsh-grok-workflow-0.2.3.tgz`（175,113 字节，sha256 `65fd720c…`），Release 工作流
- docs/RELEASING.md:119: Artifact: `npm pack` produces **43 files, ~150 kB**, `dsh-grok-workflow-0.2.2.tgz` (same file set as
- docs/RELEASING.md:133: 产物：`npm pack` 生成 **43 个文件、约 150 kB**，文件名 `dsh-grok-workflow-0.2.2.tgz`（文件集合
- docs/RELEASING.md:210: | Artifact | `dsh-grok-workflow-0.7.0.tgz`, **317,470 B**, sha256 `de443167…` |
- docs/releases/RELEASE-NOTES-0.2.1.md:60: | `dsh-grok-workflow-0.2.1.tgz` | `b1401eeb9ba0f425ab646af7f9dc12be` (npm shasum `12ba3363ac515a02dc4125787c1c04508ef2edd8`) |
- docs/releases/RELEASE-NOTES-0.3.0.md:14: | Asset | `dsh-grok-workflow-0.3.0.tgz`, 56 files, **246,493 B** (sha256 `3a8bf81b…`) |

## Migration-only references

The migration guide intentionally names old identifiers so existing users can find and update them.
- docs/MIGRATING-TO-DSH-WORKFLOW.md:17: Copy custom settings from the old row before deleting it. Retain the old grokDefault value as workflowDefault (on/off). Keep other settings unchanged unless listed below.
- docs/MIGRATING-TO-DSH-WORKFLOW.md:23: | Package dsh-grok-workflow | dsh-workflow |
- docs/MIGRATING-TO-DSH-WORKFLOW.md:24: | Bundle id grok-workflow | dsh-workflow |
- docs/MIGRATING-TO-DSH-WORKFLOW.md:25: | Bundle name dsh-grok-workflow | DSH Workflow |
- docs/MIGRATING-TO-DSH-WORKFLOW.md:26: | Main tool grok_workflow | dsh_workflow |
- docs/MIGRATING-TO-DSH-WORKFLOW.md:29: | Setting grokDefault | workflowDefault |
- docs/MIGRATING-TO-DSH-WORKFLOW.md:30: | /grok on | /workflow on |
- docs/MIGRATING-TO-DSH-WORKFLOW.md:31: | /grok off | /workflow off |
- docs/MIGRATING-TO-DSH-WORKFLOW.md:32: | /grok status | /workflow status |
- docs/MIGRATING-TO-DSH-WORKFLOW.md:33: | GROK_WORKFLOW_* environment variables | DSH_WORKFLOW_* (same suffix/value) |
- docs/MIGRATING-TO-DSH-WORKFLOW.md:35: If toolName was customized to something other than grok_workflow, retain that custom value unless you also intend to rename it. The replan companion is renamed to workflow_replan_intents because DSH reserves the dsh_replan_intents name; the
- docs/MIGRATING-TO-DSH-WORKFLOW.md:42: mv "$DSH_HOME/checkpoints/grok-workflow" "$DSH_HOME/checkpoints/dsh-workflow"
- docs/MIGRATING-TO-DSH-WORKFLOW.md:43: mv "$DSH_HOME/taskboards/grok-workflow" "$DSH_HOME/taskboards/dsh-workflow"
- docs/MIGRATING-TO-DSH-WORKFLOW.md:46: If a destination already exists, do not overwrite it; compare and merge records first. Checkpoint and task-board files also contain versioned schema identifiers. After backing up the moved folders, replace the old grok-workflow identifier s

## Explicit exclusions

- Grok Build is a third-party product name.
- @deepseek-ai/dsh-workflow is the official upstream DSH dependency.
- The two genuine 2026-11-26 screenshots are preserved byte-for-byte under docs/images/archive/ and are not shown as current UI examples.
- Historical release titles, old release package names, and dated verification evidence were not rewritten.

## Binary paths reviewed

- docs/images/archive/demo-completed-2026-11-26.png
- docs/images/archive/demo-running-2026-11-26.png
- test/fixtures/browser-firefox-safari/firefox-done.png
- test/fixtures/browser-firefox-safari/firefox-running.png
- test/fixtures/browser-firefox-safari/firefox-waiting.png
