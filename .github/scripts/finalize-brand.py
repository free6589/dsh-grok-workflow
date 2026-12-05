#!/usr/bin/env python3
"""Final tracked-file brand audit; no runtime or user profile is touched."""
import os, re, subprocess
from pathlib import Path

root = Path.cwd()
tracked = subprocess.run(["git", "ls-files", "-z"], check=True, stdout=subprocess.PIPE).stdout.decode().split("\0")
tracked = [p for p in tracked if p]
temporary = {
    ".github/scripts/finalize-brand.py",
    ".github/workflows/finalize-brand-rename.yml",
}
reports = {
    "docs/BRAND-RENAME-AUDIT.md",
    "docs/BRAND-RENAME-RESIDUALS.md",
}
migration = {"docs/MIGRATING-TO-DSH-WORKFLOW.md"}
historical = {"CHANGELOG.md", "docs/RELEASING.md", "docs/DESIGN-progress-tab.md"}
pattern = re.compile(r"dsh-grok-workflow|grok-workflow|grok_workflow|grokDefault|Grok Workflow|GROK_WORKFLOW|/grok\b|\bgrok\b", re.I)
active_hits, history_hits, migration_hits, binary = [], [], [], []

for name in tracked:
    if name in temporary or name in reports:
        continue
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
    # Third-party brand is a deliberate non-match.
    content = re.sub(r"Grok Build", "", content, flags=re.I)
    hits = [(i, line[:240]) for i, line in enumerate(content.splitlines(), 1) if pattern.search(line)]
    if not hits:
        continue
    target = migration_hits if name in migration else history_hits if name in historical or name.startswith("docs/releases/") else active_hits
    target.extend((name, i, line) for i, line in hits)

lines = [
    "# Final DSH Workflow brand residual audit",
    "",
    "Every Git-tracked path was visited using git ls-files -z. UTF-8 text files were scanned case-insensitively; binary files were recorded separately.",
    "",
    f"- Git-tracked paths visited: **{len(tracked)}**",
    f"- Current project-owned residual lines: **{len(active_hits)}**",
    f"- Historical release/soak references retained unchanged: **{len(history_hits)}**",
    f"- Migration-guide references retained for upgrade instructions: **{len(migration_hits)}**",
    f"- Binary/non-UTF-8 paths reviewed separately: **{len(binary)}**",
    "",
    "## Current project-owned residuals",
    "",
]
if active_hits:
    lines.extend(f"- {name}:{number}: {text}" for name, number, text in active_hits)
else:
    lines.append("None. No old project-brand identifier remains in current source, generated lib, tests, current documentation, SVG/configuration files, package metadata, or automation.")
lines += ["", "## Historical references retained unchanged", ""]
lines.extend(f"- {name}:{number}: {text}" for name, number, text in history_hits)
lines += [
    "",
    "## Migration-only references",
    "",
    "The migration guide intentionally names old identifiers so existing users can find and update them.",
]
lines.extend(f"- {name}:{number}: {text}" for name, number, text in migration_hits)
lines += [
    "",
    "## Explicit exclusions",
    "",
    "- Grok Build is a third-party product name.",
    "- @deepseek-ai/dsh-workflow is the official upstream DSH dependency.",
    "- The two genuine 2026-11-26 screenshots are preserved byte-for-byte under docs/images/archive/ and are not shown as current UI examples.",
    "- Historical release titles, old release package names, and dated verification evidence were not rewritten.",
    "",
    "## Binary paths reviewed",
    "",
]
lines.extend(f"- {name}" for name in binary)
(root / "docs/BRAND-RENAME-RESIDUALS.md").write_text("\n".join(lines) + "\n", encoding="utf-8")

audit_path = root / "docs/BRAND-RENAME-AUDIT.md"
audit = audit_path.read_text(encoding="utf-8")
audit += "\n## Final verification inventory (2026-12-05)\n\n"
audit += f"- Git-tracked paths revisited: **{len(tracked)}**\n"
audit += f"- Current project-owned residual lines: **{len(active_hits)}**\n"
audit += f"- Historical references classified separately: **{len(history_hits)}**\n"
audit += f"- Migration-guide references classified separately: **{len(migration_hits)}**\n"
audit += f"- Binary/non-UTF-8 paths reviewed: **{len(binary)}**\n"
audit_path.write_text(audit, encoding="utf-8")

with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as out:
    out.write(f"active_residuals={len(active_hits)}\n")
    out.write(f"historical_refs={len(history_hits)}\n")
    out.write(f"migration_refs={len(migration_hits)}\n")
print({
    "tracked": len(tracked),
    "active_residuals": len(active_hits),
    "historical_refs": len(history_hits),
    "migration_refs": len(migration_hits),
    "binary_paths": binary,
})
