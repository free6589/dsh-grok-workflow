#!/usr/bin/env python3
"""Finalize the DSH Workflow identity and produce a tracked-file residual audit."""
from pathlib import Path
import os, re, subprocess

root = Path.cwd()
changed = []
for folder in ("src", "test"):
    for path in (root / folder).rglob("*"):
        if not path.is_file() or path.suffix not in (".ts", ".tsx", ".js", ".jsx", ".json", ".md"):
            continue
        text = path.read_text(encoding="utf-8")
        before = text
        text = text.replace("grok_replan_intents", "workflow_replan_intents")
        text = text.replace("__grokGuardianEventSource", "__dshWorkflowGuardianEventSource")
        text = text.replace("grok_", "dsh_")
        if text != before:
            path.write_text(text, encoding="utf-8")
            changed.append(path.relative_to(root).as_posix())

for name in ("src/steering.ts", "src/script-parts/params.ts"):
    path = root / name
    text = path.read_text(encoding="utf-8")
    if "grok_replan_intents" in text:
        raise SystemExit("replan tool identity was not migrated in " + name)

migration_docs = {
    "docs/BRAND-RENAME-AUDIT.md",
    "docs/BRAND-RENAME-RESIDUALS.md",
    "docs/MIGRATING-TO-DSH-WORKFLOW.md",
}
historical_docs = {
    "CHANGELOG.md",
    "docs/RELEASING.md",
    "docs/DESIGN-progress-tab.md",
}
pattern = re.compile(
    r"dsh-grok-workflow|grok-workflow|grok_workflow|grokDefault|Grok Workflow|GROK_WORKFLOW|/grok\b|\bgrok\b",
    re.IGNORECASE,
)
tracked = subprocess.run(
    ["git", "ls-files", "-z"], check=True, stdout=subprocess.PIPE
).stdout.decode("utf-8").split("\0")
tracked = [item for item in tracked if item]
active, historical, binary = [], [], []
for name in tracked:
    if name in migration_docs or name.startswith("docs/releases/"):
        is_historical = True
    else:
        is_historical = name in historical_docs
    path = root / name
    try:
        data = path.read_bytes()
    except OSError:
        continue
    if b"\0" in data:
        binary.append(name)
        continue
    try:
        content = data.decode("utf-8")
    except UnicodeDecodeError:
        binary.append(name)
        continue
    content = re.sub(r"Grok Build", "", content, flags=re.IGNORECASE)
    matches = []
    for index, line in enumerate(content.splitlines(), 1):
        if pattern.search(line):
            matches.append((index, line[:240]))
    if matches:
        target = historical if is_historical else active
        target.extend((name, number, line) for number, line in matches)

residual_report = [
    "# Final DSH Workflow brand residual audit",
    "",
    "The scan visited every Git-tracked path using git ls-files -z.",
    "",
    f"- Tracked paths visited: **{len(tracked)}**",
    f"- Source/test files changed in this finalization pass: **{len(changed)}**",
    f"- Non-historical project-owned residual lines: **{len(active)}**",
    f"- Historical documentation/reference lines retained: **{len(historical)}**",
    f"- Binary/non-UTF-8 paths inspected but not text-scanned: **{len(binary)}**",
    "",
    "## Current project-owned residuals",
    "",
]
if active:
    residual_report.extend(f"- {name}:{line} {text}" for name, line, text in active)
else:
    residual_report.append("None. The current source, generated library, tests, current documentation, configuration, package metadata and scripts contain no old project-brand identifiers.")
residual_report += [
    "",
    "## Historical references retained unchanged",
    "",
    "These are dated release artifacts, old package archive names, or historical soak evidence. They are not current install identifiers and were not rewritten.",
]
residual_report.extend(f"- {name}:{line} {text}" for name, line, text in historical)
residual_report += [
    "",
    "## Explicit exceptions",
    "",
    "- Grok Build is a third-party product name, not this repository brand.",
    "- @deepseek-ai/dsh-workflow is the official upstream DSH dependency and is unchanged.",
    "- The 2026-11-26 PNG screenshots are retained byte-for-byte under docs/images/archive/; README no longer presents them as current UI screenshots.",
    "- Migration documentation intentionally names old settings, commands and paths so existing users can migrate them.",
    "",
    "## Binary paths inspected",
    "",
]
residual_report.extend(f"- {name}" for name in binary)
(root / "docs/BRAND-RENAME-RESIDUALS.md").write_text("\n".join(residual_report) + "\n", encoding="utf-8")

audit_path = root / "docs/BRAND-RENAME-AUDIT.md"
audit = audit_path.read_text(encoding="utf-8")
audit += "\n## Final pass (2026-12-05)\n\n"
audit += f"- Git-tracked paths rechecked: **{len(tracked)}**\n"
audit += f"- Source/test files needing the final internal-name correction: **{len(changed)}**\n"
audit += f"- Active project-owned residual lines after the final scan: **{len(active)}**\n"
audit += f"- Historical references retained and classified separately: **{len(historical)}**\n"
audit += f"- Binary/non-UTF-8 files reviewed separately: **{len(binary)}**\n"
audit_path.write_text(audit, encoding="utf-8")

with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as out:
    out.write(f"active_residuals={len(active)}\n")
print({
    "tracked": len(tracked),
    "final_source_test_files_changed": len(changed),
    "active_residual_lines": len(active),
    "historical_reference_lines": len(historical),
    "binary_files": binary,
    "changed_paths": changed,
})
