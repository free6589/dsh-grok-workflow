import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Every standard hook this bundle registers is read back under the prop name DSH
 * actually hands it.
 *
 * The host does not pass a hook through under the name the registration used. DSH
 * 0.2.3-alpha.3 (`@deepseek-ai/dsh-client-ui-renderer/lib/client.js`,
 * `bindInjectSources`) walks `face.hooks` and writes each source as
 * `bound[standardHookPropName(name)]`, and `standardHookPropName`
 * (`@deepseek-ai/dsh-client-ui-slots/lib/client.js`) is:
 *
 *     `use${name[0]?.toUpperCase() ?? ''}${name.slice(1)}`
 *
 * So `hooks: { workflowProgress: source }` reaches the component as
 * `props.useWorkflowProgress` — capital `W`. The bundle used to read
 * `props.useworkflowProgress`, which is `undefined` at every real render: the tab
 * silently fell back to its empty snapshot and drew `progress.empty.title` (this
 * session's "这次会话还没有工作流进度") while the session log already carried a
 * `run-start` and six `agent-start` records. No unit test caught it because every
 * fixture passed the prop in by hand and never went through the renderer.
 *
 * These cases close that hole without importing the DSH renderer: the rule is
 * mirrored here (and cited), and the assertion is made against the shipped bundle's
 * own source text, so renaming either half — the registration or the read — fails.
 */

const SOURCE = readFileSync(new URL('../src/client/index.js', import.meta.url), 'utf8')

/** The prop name DSH derives from one hook name (mirror of `standardHookPropName`). */
function standardHookPropName(name: string): string {
  return `use${name[0]?.toUpperCase() ?? ''}${name.slice(1)}`
}

/** Every hook name the bundle registers, in source order. */
function registeredHooks(source: string): string[] {
  const names: string[] = []
  for (const match of source.matchAll(/hooks:\s*\{\s*([A-Za-z_$][\w$]*)\s*:/g)) {
    const name = match[1]
    if (name === undefined) continue
    if (!names.includes(name)) names.push(name)
  }
  return names
}

describe('standard hook prop names', () => {
  it('registers at least one hook (the guard is not vacuous)', () => {
    expect(registeredHooks(SOURCE).length).toBeGreaterThan(0)
  })

  it('reads every registered hook under the name the renderer derives', () => {
    const missing: string[] = []
    for (const hook of registeredHooks(SOURCE)) {
      if (!SOURCE.includes(`props.${standardHookPropName(hook)}`)) missing.push(`${hook} → props.${standardHookPropName(hook)}`)
    }
    expect(missing).toEqual([])
  })

  it('reads no hook under the un-capitalized name', () => {
    // The exact shape that shipped: `use` + the hook name unchanged.
    const wrong: string[] = []
    for (const hook of registeredHooks(SOURCE)) {
      const uncapitalized = `props.use${hook}`
      if (standardHookPropName(hook) === uncapitalized) continue
      if (SOURCE.includes(uncapitalized)) wrong.push(uncapitalized)
    }
    expect(wrong).toEqual([])
  })

  it('names the progress source exactly as the renderer does', () => {
    // Pinned literally as well: the progress tab is the one hook whose prop name a
    // hand-built fixture can lie about, and the empty tab is what that cost.
    expect(registeredHooks(SOURCE)).toContain('workflowProgress')
    expect(SOURCE).toContain('props.useWorkflowProgress')
    expect(SOURCE).not.toContain('props.useworkflowProgress')
  })
})
