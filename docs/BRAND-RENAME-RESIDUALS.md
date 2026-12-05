# Final DSH Workflow brand residual audit

- Git-tracked paths inspected: **698**
- Current project-owned old-brand residual lines: **0**
- Historical release/soak references retained: **11**
- Binary/non-UTF-8 paths reviewed: **5**
- Duplicate 'workflow workflow' user-facing phrases: **0**

## Current project-owned residuals

None. Current source, lib, tests, docs, SVG, settings, package metadata, and automation contain no old project-brand identifiers.

## Historical records retained unchanged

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

## Binary files inspected

- docs/images/archive/demo-completed-2026-11-26.png
- docs/images/archive/demo-running-2026-11-26.png
- test/fixtures/browser-firefox-safari/firefox-done.png
- test/fixtures/browser-firefox-safari/firefox-running.png
- test/fixtures/browser-firefox-safari/firefox-waiting.png

## Explicit exceptions

- Grok Build is a third-party product name.
- @deepseek-ai/dsh-workflow is the official upstream dependency.
- Release tags/assets and dated historical verification entries are not rewritten.
- Old PNG screenshots are preserved byte-for-byte under docs/images/archive/ and are not presented as current UI screenshots.
- The migration guide intentionally documents previous settings, commands and file paths.
