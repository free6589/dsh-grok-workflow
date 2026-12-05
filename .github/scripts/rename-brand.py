#!/usr/bin/env python3
"""One-shot, tracked-file-only migration from DSH Grok Workflow to DSH Workflow."""
import json, re, subprocess
from pathlib import Path

root = Path.cwd()
tracked = subprocess.run(["git", "ls-files", "-z"], check=True, stdout=subprocess.PIPE).stdout.decode().split("\0")
tracked = [x for x in tracked if x and x not in (".github/scripts/rename-brand.py", ".github/workflows/brand-rename-once.yml")]
changed, binary, kept = [], [], []

def category(name):
    if name.startswith(("src/", "lib/")): return "runtime/build output"
    if name.startswith("test/"): return "tests/fixtures"
    if name.startswith("docs/images/"): return "SVG/visual assets"
    if name.startswith(("docs/", "README")) or name in ("CHANGELOG.md", "AGENTS.md"): return "documentation"
    if name.startswith((".github/", "scripts/")): return "automation/scripts"
    return "package/root configuration"

def protect(value):
    marker = "__DSH_WORKFLOW_KEEP_" + str(len(kept)) + "__"
    kept.append(value)
    return marker

for name in tracked:
    path = root / name
    try:
        raw = path.read_bytes()
    except OSError:
        continue
    if b"\0" in raw:
        binary.append(name)
        continue
    try:
        original = raw.decode("utf-8")
    except UnicodeDecodeError:
        binary.append(name)
        continue
    matches = re.findall(r"dsh-grok-workflow|grok-workflow|grok_workflow|grokDefault|Grok Workflow|GROK_WORKFLOW|/grok\b|\bgrok\b", original, re.I)
    if not matches:
        continue

    text = re.sub(r"Grok Build", lambda m: protect(m.group()), original, flags=re.I)
    text = re.sub(r"grok\\s+workflow", "DSH Workflow", text, flags=re.I)
    text = re.sub(r"grok\\s+workflow", "DSH Workflow", text, flags=re.I)
    text = text.replace("DSH Grok Workflow", "DSH Workflow").replace("dsh Grok Workflow", "DSH Workflow")
    text = re.sub(r"Grok Workflow for DSH v\d+\.\d+\.\d+", lambda m: protect(m.group()), text, flags=re.I)
    text = re.sub(r"dsh-grok-workflow-\d+\.\d+\.\d+\.tgz", lambda m: protect(m.group()), text, flags=re.I)

    for old, new in [
        ("dsh-grok-workflow", "dsh-workflow"),
        ("grok-workflow", "dsh-workflow"),
        ("grok_workflow", "dsh_workflow"),
        ("grokDefault", "workflowDefault"),
        ("GROK_WORKFLOW", "DSH_WORKFLOW"),
        ("GROK_USAGE_TEXT", "WORKFLOW_USAGE_TEXT"),
        ("grok-progress", "dsh-workflow-progress"),
        ("grok-coordination", "dsh-workflow-coordination"),
        ("GrokWorkflow", "Workflow"),
        ("GrokCommand", "WorkflowCommand"),
        ("grokCommand", "workflowCommand"),
        ("grokStatusText", "workflowStatusText"),
        ("Grok Workflow", "DSH Workflow"),
        ("grok workflow", "DSH Workflow"),
        ("grok-mode", "workflow-mode"),
        ("grok mode", "workflow mode"),
        ("grok_replan_intents", "workflow_replan_intents"),
        ("grok_replan_intents", "workflow_replan_intents"),
        ("grok_", "dsh_"),
        ("GROK_", "DSH_WORKFLOW_"),
    ]:
        text = text.replace(old, new)
    text = re.sub("grok", "workflow", text, flags=re.I)
    for index, value in enumerate(kept):
        text = text.replace("__DSH_WORKFLOW_KEEP_" + str(index) + "__", value)
    if text != original:
        path.write_text(text, encoding="utf-8")
        changed.append((name, len(matches), category(name)))


# The existing genuine screenshots show the previous tool name. Keep the original
# bytes in an archive and remove them from the current-product README examples.
for old_name, archived_name in [
    ("docs/images/demo-running.png", "docs/images/archive/demo-running-2026-11-26.png"),
    ("docs/images/demo-completed.png", "docs/images/archive/demo-completed-2026-11-26.png"),
]:
    src = root / old_name
    dst = root / archived_name
    if src.exists() and not dst.exists():
        dst.parent.mkdir(parents=True, exist_ok=True)
        src.rename(dst)
        if old_name in binary:
            binary.remove(old_name)
        binary.append(archived_name)

def replace_readme_section(filename, heading, next_heading, replacement):
    path = root / filename
    content = path.read_text(encoding="utf-8")
    start = content.find(heading)
    end = content.find(next_heading, start + len(heading))
    if start < 0 or end < 0:
        raise SystemExit("Cannot locate screenshot section in " + filename)
    path.write_text(content[:start] + replacement + content[end:], encoding="utf-8")

replace_readme_section(
    "README.md",
    "## Real DSH screenshots",
    "## Install",
    "## Historical screenshot archive\n\n"
    "The real DSH screenshots captured on 2026-11-26 are retained under "
    "docs/images/archive/. They show the previous tool name and are not current "
    "DSH Workflow UI examples. New screenshots will be added only after a real "
    "run on the renamed build has been captured.\n\n",
)
replace_readme_section(
    "README.zh-CN.md",
    "## 真实运行截图",
    "## 安装",
    "## 历史截图归档\n\n"
    "2026-11-26 拍摄的真实 DSH 截图已保留在 docs/images/archive/，其中显示的是旧工具名称，"
    "不能代表当前 DSH Workflow 界面。只有在新版本上真实运行并重新截图后，才会作为当前界面示例展示。\n\n",
)

# The one-time public tool name is dsh_workflow. Its replan companion uses a
# non-reserved workflow_ prefix because DSH reserves the dsh_replan_intents name.
steering_path = root / "src/steering.ts"
steering_text = steering_path.read_text(encoding="utf-8").replace(
    "dsh_replan_intents", "workflow_replan_intents"
)
steering_path.write_text(steering_text, encoding="utf-8")
block_test = root / "test/block-flag.spec.ts"
block_test_text = block_test.read_text(encoding="utf-8").replace(
    "dsh_replan_intents", "workflow_replan_intents"
)
block_test.write_text(block_test_text, encoding="utf-8")

# Update tests for the intentionally bumped configuration version.
config_test = root / "test/config.spec.ts"
config_test_text = config_test.read_text(encoding="utf-8")
config_test_text = config_test_text.replace(
    "toThrow(/configVersion must be an integer between 1 and 1/)",
    "toThrow(/configVersion must be an integer between 1 and 2/)"
)
config_test_text = config_test_text.replace(
    """      'childTimeoutMs', 'workflowDefault', 'guardianModel', 'iterateIntervalMin', 'iterateTemplate', 'loopEnabled',
      'loopFailStreak', 'loopIntervalMin', 'loopMaxRounds', 'maxConcurrency', 'maxTasks', 'replan',
      'roles', 'switchOnRateLimit', 'synthesis', 'timeoutMs',
""",
    """      'childTimeoutMs', 'guardianModel', 'iterateIntervalMin', 'iterateTemplate', 'loopEnabled',
      'loopFailStreak', 'loopIntervalMin', 'loopMaxRounds', 'maxConcurrency', 'maxTasks', 'replan',
      'roles', 'switchOnRateLimit', 'synthesis', 'timeoutMs', 'workflowDefault',
"""
)
config_test.write_text(config_test_text, encoding="utf-8")

projection_test = root / "test/settings-projection.spec.ts"
projection_text = projection_test.read_text(encoding="utf-8").replace(
    "'childTimeoutMs', 'workflowDefault', 'guardianModel', 'iterateIntervalMin'",
    "'childTimeoutMs', 'guardianModel', 'iterateIntervalMin'"
).replace(
    "'switchOnRateLimit', 'synthesis', 'timeoutMs',",
    "'switchOnRateLimit', 'synthesis', 'timeoutMs', 'workflowDefault',"
)
projection_test.write_text(projection_text, encoding="utf-8")

# Current test instructions must use the new package tarball name; old filenames
# in release-history documents remain protected and unchanged.
local_test = root / "docs/LOCAL-TESTING.md"
local_text = local_test.read_text(encoding="utf-8").replace(
    "dsh-grok-workflow-", "dsh-workflow-"
).replace(
    "dsh-grok-workflow", "dsh-workflow"
)
local_test.write_text(local_text, encoding="utf-8")


pkg_path = root / "package.json"
pkg = json.loads(pkg_path.read_text())
pkg.update({
    "name": "dsh-workflow",
    "description": "DSH Workflow: bounded plan, execute, verify, retry, and synthesize workflows for DeepSeek Harness",
    "repository": {"type": "git", "url": "git+https://github.com/free6589/dsh-workflow.git"},
    "homepage": "https://github.com/free6589/dsh-workflow#readme",
    "bugs": {"url": "https://github.com/free6589/dsh-workflow/issues"},
})
pkg_path.write_text(json.dumps(pkg, ensure_ascii=False, indent=2) + "\n")

config_path = root / "src/config.ts"
config = config_path.read_text()
config = config.replace("export const CONFIG_VERSION = 1", "export const CONFIG_VERSION = 2")
config_path.write_text(config)

bundle_path = root / "cordis.patch.yml"
bundle = bundle_path.read_text(encoding="utf-8").replace("name: dsh-workflow", "name: DSH Workflow")
bundle_path.write_text(bundle, encoding="utf-8")

audit = [
    "# DSH Workflow brand migration audit", "",
    "Generated by visiting every Git-tracked path with git ls-files -z.", "",
    "- Git-tracked paths visited: **" + str(len(tracked)) + "**",
    "- Text files changed: **" + str(len(changed)) + "**",
    "- Before-state matches in changed text files: **" + str(sum(x[1] for x in changed)) + "**",
    "- Binary/non-UTF-8 files inspected but not text-rewritten: **" + str(len(binary)) + "**", "",
    "| File | Before-state matches | Category |", "|---|---:|---|",
]
audit += ["| " + name + " | " + str(count) + " | " + kind + " |" for name, count, kind in sorted(changed)]
audit += [
    "", "## Deliberate exceptions", "",
    "- Grok Build is an official third-party product name.",
    "- Historical GitHub Release titles and uploaded package archive filenames remain immutable historical artifact labels; no Release or tag was changed.",
    "- The upstream dependency @deepseek-ai/dsh-workflow retains its official package name.",
    "- PNG screenshots are preserved byte-for-byte. They are not edited or presented as new captures.",
    "", "## Binary/manual visual review", "",
]
audit += ["- " + name for name in binary]
(root / "docs/BRAND-RENAME-AUDIT.md").write_text("\n".join(audit) + "\n")

migration = """# Migrating to DSH Workflow

This update changes the package, bundle, command, tool, configuration, and project-owned storage names. Existing profiles need a one-time manual update.

## Update the profile bundle row

Replace the old plugin row with this new identity. Do not leave both rows enabled:

~~~yaml
- id: dsh-workflow
  name: DSH Workflow
  config:
    workflowDefault: off
    toolName: dsh_workflow
~~~

Copy custom settings from the old row before deleting it. Retain the old grokDefault value as workflowDefault (on/off). Keep other settings unchanged unless listed below.

## Rename public entry points

| Previous | New |
|---|---|
| Package dsh-grok-workflow | dsh-workflow |
| Bundle id grok-workflow | dsh-workflow |
| Bundle name dsh-grok-workflow | DSH Workflow |
| Main tool grok_workflow | dsh_workflow |
| Replan companion grok_replan_intents | workflow_replan_intents |
| Block tool prefix grok_ | dsh_ |
| Setting grokDefault | workflowDefault |
| /grok on | /workflow on |
| /grok off | /workflow off |
| /grok status | /workflow status |
| GROK_WORKFLOW_* environment variables | DSH_WORKFLOW_* (same suffix/value) |

If toolName was customized to something other than grok_workflow, retain that custom value unless you also intend to rename it. The replan companion is renamed to workflow_replan_intents because DSH reserves the dsh_replan_intents name; the intake block tools use the dsh_ prefix.

## Move saved plugin data safely

Stop the DSH profile first. Back up DSH_HOME before moving data. Move directories only when the destination does not already exist:

~~~sh
mv "$DSH_HOME/checkpoints/grok-workflow" "$DSH_HOME/checkpoints/dsh-workflow"
mv "$DSH_HOME/taskboards/grok-workflow" "$DSH_HOME/taskboards/dsh-workflow"
~~~

If a destination already exists, do not overwrite it; compare and merge records first. Checkpoint and task-board files also contain versioned schema identifiers. After backing up the moved folders, replace the old grok-workflow identifier strings in JSON/JSONL files with dsh-workflow. Do not run a blind replacement over the whole DSH home.

Update old environment variable names in the shell, service unit, or container configuration that starts DSH.

## Existing sessions and screenshots

Existing DSH session logs remain historical records and are not rewritten. Start a new session to use the renamed command and progress event names. The two real PNG screenshots captured on 2026-11-26 have been moved, byte-for-byte, to docs/images/archive/ because they show the former tool name; they are not current UI examples.

## Command name availability

The current documented DSH built-in command list includes /goal, /plan, /feedback, /compact, /permission, and /export; it does not list /workflow. Confirm the effective command list in the target profile after installation.

## Verify after upgrading

Run the profile-specific dsh --dump-config command. Confirm there is exactly one dsh-workflow bundle row, the model tool list contains dsh_workflow, and /workflow status responds. A real end-to-end run must be tested in a copied, isolated profile with a configured model route.
"""
(root / "docs/MIGRATING-TO-DSH-WORKFLOW.md").write_text(migration, encoding="utf-8")

# Final scan: exclude only the migration artifacts and explicit immutable external history.
residuals = []
for name in tracked:
    if name in (".github/scripts/rename-brand.py", ".github/workflows/brand-rename-once.yml", "docs/BRAND-RENAME-AUDIT.md", "docs/MIGRATING-TO-DSH-WORKFLOW.md"):
        continue
    path = root / name
    try:
        data = path.read_bytes()
        if b"\\0" in data:
            continue
        probe = data.decode("utf-8")
    except (OSError, UnicodeDecodeError):
        continue
    probe = re.sub(r"Grok Build", "", probe, flags=re.I)
    probe = re.sub(r"Grok Workflow for DSH v[0-9]+[.][0-9]+[.][0-9]+", "", probe, flags=re.I)
    probe = re.sub(r"dsh-grok-workflow-[0-9]+[.][0-9]+[.][0-9]+[.]tgz", "", probe, flags=re.I)
    if "grok" in probe.lower():
        residuals.append(name)
(root / "docs/BRAND-RENAME-RESIDUALS.md").write_text(
    "# Final old-brand residual scan\\n\\n" +
    ("No non-exempt old project-brand identifiers were found.\\n" if not residuals else "\\n".join("- " + x for x in residuals) + "\\n"),
    encoding="utf-8",
)
if residuals:
    raise SystemExit("Final brand scan found non-exempt residuals in: " + ", ".join(residuals))

print(json.dumps({
    "tracked_paths_visited": len(tracked),
    "changed_text_files": len(changed),
    "pre_rename_match_count": sum(x[1] for x in changed),
    "binary_or_non_utf8_paths": binary,
}, ensure_ascii=False))
