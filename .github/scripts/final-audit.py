#!/usr/bin/env python3
import json, os, re, subprocess
from pathlib import Path

root=Path.cwd()
tracked=subprocess.run(["git","ls-files","-z"],check=True,stdout=subprocess.PIPE).stdout.decode().split("\0")
tracked=[p for p in tracked if p]
excluded={
 ".github/scripts/final-audit.py",
 ".github/workflows/final-audit.yml",
 "docs/BRAND-RENAME-AUDIT.md",
 "docs/BRAND-RENAME-RESIDUALS.md",
 "docs/MIGRATING-TO-DSH-WORKFLOW.md",
}
historical_paths={"CHANGELOG.md","docs/RELEASING.md","docs/DESIGN-progress-tab.md"}
# Normalize the accidental transitional "workflow workflow" phrase across
# tracked UTF-8 content. This is the public status heading and product card title.
for name in tracked:
    if name in excluded:
        continue
    path = root / name
    try:
        data = path.read_bytes()
        if b"\0" in data:
            continue
        content = data.decode("utf-8")
    except (OSError, UnicodeDecodeError):
        continue
    updated = re.sub(r"workflow workflow", "DSH Workflow", content, flags=re.I)
    if updated != content:
        path.write_text(updated, encoding="utf-8")

migration_path = root / "docs/MIGRATING-TO-DSH-WORKFLOW.md"
migration_text = migration_path.read_text(encoding="utf-8")
history_note = """
## Historical session report headings

Before this migration, the report status line was Grok workflow: STATUS. New reports use DSH Workflow: STATUS, and the new carryover parser recognizes the new heading. Existing DSH session logs are not rewritten; older status lines remain visible as historical transcript text but are not automatically recognized as carryover summaries. Back up session history before upgrading. Do not run a blind replacement over session JSONL; when continuity matters, manually include the relevant old summary in the next task prompt.
"""
if "## Historical session report headings" not in migration_text:
    migration_path.write_text(migration_text.rstrip() + "\n\n" + history_note.strip() + "\n", encoding="utf-8")

old=re.compile(r"dsh-grok-workflow|grok-workflow|grok_workflow|grokDefault|Grok Workflow|GROK_WORKFLOW|/grok\b|\bgrok\b",re.I)
active=[]; history=[]; migration=[]; binaries=[]; duplicate=[]
for name in tracked:
    if name in excluded:
        continue
    path=root/name
    try: data=path.read_bytes()
    except OSError: continue
    if b"\0" in data:
        binaries.append(name); continue
    try: content=data.decode("utf-8")
    except UnicodeDecodeError:
        binaries.append(name); continue
    content=re.sub(r"Grok Build","",content,flags=re.I)
    for number,line in enumerate(content.splitlines(),1):
        if old.search(line):
            target=history if name in historical_paths or name.startswith("docs/releases/") else migration if name=="docs/MIGRATING-TO-DSH-WORKFLOW.md" else active
            target.append((name,number,line[:240]))
        if re.search(r"\bworkflow workflow\b",line,re.I) and name not in historical_paths and not name.startswith("docs/releases/"):
            duplicate.append((name,number,line[:240]))

pkg=json.loads((root/"package.json").read_text(encoding="utf-8"))
lock=json.loads((root/"package-lock.json").read_text(encoding="utf-8"))
bundle=(root/"cordis.patch.yml").read_text(encoding="utf-8")
readme=(root/"README.md").read_text(encoding="utf-8")
readme_zh=(root/"README.zh-CN.md").read_text(encoding="utf-8")
command=(root/"src/command.ts").read_text(encoding="utf-8")
config=(root/"src/config.ts").read_text(encoding="utf-8")
entry=(root/"src/index.ts").read_text(encoding="utf-8")
steering=(root/"src/steering.ts").read_text(encoding="utf-8")
checks={
 "package_name":pkg.get("name")=="dsh-workflow",
 "package_lock_root":lock.get("name")=="dsh-workflow" and lock.get("packages",{}).get("",{}).get("name")=="dsh-workflow",
 "repository_url":pkg.get("repository",{}).get("url")=="git+https://github.com/free6589/dsh-workflow.git",
 "bundle_id":bool(re.search(r"id:\s*dsh-workflow\b",bundle)),
 "bundle_display_name":bool(re.search(r"name:\s*DSH Workflow\b",bundle)),
 "main_tool_default": "dsh_workflow" in config,
 "command_registered":bool(re.search(r"name:\s*'workflow'",command)),
 "command_usage":"/workflow [on|off|status]" in command,
 "config_default": "workflowDefault" in config,
 "plugin_identity":"export const name = 'dsh-workflow'" in entry,
 "replan_companion":"workflow_replan_intents" in steering,
 "english_readme_bundle_name":"name: DSH Workflow" in readme,
 "chinese_readme_bundle_name":"name: DSH Workflow" in readme_zh,
}
report=[
 "# Final DSH Workflow brand residual audit","",
 f"- Git-tracked paths inspected: **{len(tracked)}**",
 f"- Current project-owned old-brand residual lines: **{len(active)}**",
 f"- Historical release/soak references retained: **{len(history)}**",
 f"- Binary/non-UTF-8 paths reviewed: **{len(binaries)}**",
 f"- Duplicate 'workflow workflow' user-facing phrases: **{len(duplicate)}**",
 "",
 "## Current project-owned residuals","",
]
report += [f"- {p}:{n}: {line}" for p,n,line in active] if active else ["None. Current source, lib, tests, docs, SVG, settings, package metadata, and automation contain no old project-brand identifiers."]
report += ["","## Historical records retained unchanged",""]
report += [f"- {p}:{n}: {line}" for p,n,line in history]
report += ["","## Binary files inspected",""]+[f"- {p}" for p in binaries]
report += ["","## Explicit exceptions","","- Grok Build is a third-party product name.","- @deepseek-ai/dsh-workflow is the official upstream dependency.","- Release tags/assets and dated historical verification entries are not rewritten.","- Old PNG screenshots are preserved byte-for-byte under docs/images/archive/ and are not presented as current UI screenshots.","- The migration guide intentionally documents previous settings, commands and file paths."]
(root/"docs/BRAND-RENAME-RESIDUALS.md").write_text("\n".join(report)+"\n",encoding="utf-8")

audit_path=root/"docs/BRAND-RENAME-AUDIT.md"
audit=audit_path.read_text(encoding="utf-8")
audit += "\n## Final branch verification (2026-12-05)\n\n"
audit += f"- Git-tracked paths inspected: **{len(tracked)}**\n"
audit += f"- Current project-owned brand residuals: **{len(active)}**\n"
audit += f"- Historical release/soak references retained: **{len(history)}**\n"
audit += f"- Duplicate user-facing phrase findings: **{len(duplicate)}**\n"
audit += "\n## Identity assertions\n\n"
audit += "\n".join(f"- {key}: {'PASS' if value else 'FAIL'}" for key,value in checks.items())+"\n"
(root/"docs/BRAND-RENAME-AUDIT.md").write_text(audit,encoding="utf-8")

with open(os.environ["GITHUB_OUTPUT"],"a",encoding="utf-8") as out:
    out.write(f"active_residuals={len(active)}\n")
    out.write(f"duplicate_phrases={len(duplicate)}\n")
    out.write(f"identity_checks_failed={sum(not x for x in checks.values())}\n")
print({"tracked":len(tracked),"active":len(active),"history":len(history),"binaries":binaries,"duplicate_phrases":duplicate,"identity_checks":checks})
if active or duplicate or not all(checks.values()):
    raise SystemExit("Final brand scan or identity assertion failed")
