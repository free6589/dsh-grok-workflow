/**
 * House rules: the switch attaches a fixed rule block, and off attaches nothing.
 *
 * The operator's requirement (§9) has two halves and this file pins both:
 *
 * - **On**: the session's own mode record is enabled, so every user-authored message of
 *   the batch gains one trailing text block — the three self-checks (touch things / more
 *   than one step / needs acceptance), the routing sentence, and the named forbidden list
 *   (built-in team collaboration, shared task board, bare subagent).
 * - **Off**: a session with no record, or a record with `enabled: false`, gets the very
 *   decision object the loop proposed — not a copy that happens to match — which is what
 *   makes "off attaches nothing" observable.
 *
 * Also pinned: a delegated child is skipped (its "user" message is its parent's prompt),
 * a schedule/plugin message is skipped (not the operator speaking), and the rule names the
 * live `toolName` rather than a hard-coded one.
 */
import { SESSION_FORMAT_VERSION, Session } from '@deepseek-ai/dsh-session'
import { createSystemMessage, createUserMessage } from '@deepseek-ai/dsh-llm'
import type{ UserMessage } from '@deepseek-ai/dsh-llm'
import { describe, expect, it } from 'vitest'
import {
  houseRuleText,
  houseRuleTextEn,
  houseRuleTextZh,
  houseRulesOn,
  installHouseRules,
  withHouseRules,
} from '../src/house-rules.js'
import { setMode } from '../src/mode.js'
import { resolveConfig } from '../src/config.js'

/* ---------------------------------------------------------------- fixtures -- */

/** A session with a head, so a plugin-written record is a legal append. */
function headed(id: string): Session {
  const session = Session.create(id as never)
  const start ={ turn: 0, step: 1 }
  session.append('step/start', start)
  const head ={ turn: 0, step: 1, message: createSystemMessage('test head') }
  session.append('system/message', head,{ surfaceOp: 'append' })
  session.append('step/end', start)
  return session
}

function userMessage(text: string, kind = 'user'): UserMessage {
  const content = [{ type: 'text' as const, text }]
  const source ={ kind }
  const input ={ content, source: source as never }
  return createUserMessage(input) as UserMessage
}

function grokOn(session: Session, turn = 1): void {
  const record ={ v: 1 as const, enabled: true, turn, setBy: 'command:/grok', workflowMode: 'full' as const }
  expect(setMode(session, record).ok).toBe(true)
}

function grokOff(session: Session, turn = 1): void {
  const record ={ v: 1 as const, enabled: false, turn, setBy: 'command:/grok off' }
  expect(setMode(session, record).ok).toBe(true)
}

interface Payload {
  agent:{ session: Session }
  messages: UserMessage[]
  turn: number
  step: number
}

type Decision =
  |{ kind: 'reject' }
  |{ kind: 'enter', messages: UserMessage[] }

interface Harness {
  dispatch: (payload: Partial<Payload>, next?: () => Promise<Decision>) => Promise<Decision>
  warnings: () => string[]
}

interface InstallOptions {
  toolName?: string
}

/** Install the real listener over a capture-only context. */
function harness(options: InstallOptions = {}): Harness {
  const handlers: Array<(payload: Payload, next: () => Promise<Decision>) => Promise<Decision>> = []
  const warnings: string[] = []
  const raw = options.toolName === undefined ? {} :{ toolName: options.toolName }
  const config = resolveConfig(raw as never)
  const on = (event: string, handler: unknown) => {
    expect(event).toBe('agent/pre-step')
    handlers.push(handler as never)
    return () => {}
  }
  const logger ={ warn: (text: string) =>{ warnings.push(text) } }
  const ctx ={ on }
  installHouseRules({ ctx, logger, config })
  expect(handlers).toHaveLength(1)
  return {
    dispatch: async (payload, next) => {
      const agent ={ session: headed('sess-house-rules') }
      const full ={ agent, messages: [], turn: 1, step: 1, ...payload } as Payload
      const base = next ?? (async () => {
        return{ kind: 'enter', messages: full.messages } as Decision
      })
      return await handlers[0]!(full, base)
    },
    warnings: () => warnings,
  }
}

/** Every text block of one message, in order. */
function texts(message: UserMessage): string[] {
  return message.content
    .filter((block): block is{ type: 'text', text: string } => block.type === 'text')
    .map(block => block.text)
}

/* ------------------------------------------------------------------- text -- */

describe('the rule block carries the three checks and the named forbidden list', () => {
  it('asks the operator three questions, in order, in Chinese', () => {
    const text = houseRuleTextZh('grok_workflow')
    expect(text).toContain('动不动东西')
    expect(text).toContain('超不超过一步')
    expect(text).toContain('要不要验收')
    expect(text.indexOf('动不动东西')).toBeLessThan(text.indexOf('超不超过一步'))
    expect(text.indexOf('超不超过一步')).toBeLessThan(text.indexOf('要不要验收'))
  })

  it('routes all three answers and names the forbidden roads', () => {
    const text = houseRuleTextZh('grok_workflow')
    expect(text).toContain('后台跑')
    expect(text).toContain('直接聊')
    expect(text).toContain('拿不准')
    expect(text).toContain('自带团队协作')
    expect(text).toContain('共享任务板')
    expect(text).toContain('裸子代理')
  })

  it('names the live tool rather than a hard-coded one', () => {
    expect(houseRuleTextZh('my_tool')).toContain('my_tool')
    expect(houseRuleTextZh('my_tool')).not.toContain('grok_workflow')
    expect(houseRuleTextEn('my_tool')).toContain('my_tool')
    expect(houseRuleText('my_tool', 'zh')).toBe(houseRuleTextZh('my_tool'))
    expect(houseRuleText('my_tool', 'en')).toBe(houseRuleTextEn('my_tool'))
  })

  it('carries the same three checks in English', () => {
    const text = houseRuleTextEn('grok_workflow')
    expect(text).toContain('touch things')
    expect(text).toContain('more than one step')
    expect(text).toContain('need acceptance')
    expect(text).toContain('built-in team collaboration')
    expect(text).toContain('shared task board')
    expect(text).toContain('bare subagents')
  })
})

/* ----------------------------------------------------------------- switch -- */

describe('the switch is the session own mode record', () => {
  it('answers on only for an explicit per-session enable, never the deployment default', () => {
    const session = headed('sess-toggle')
    expect(houseRulesOn(session)).toBe(false)
    grokOn(session)
    expect(houseRulesOn(session)).toBe(true)
    grokOff(session, 2)
    expect(houseRulesOn(session)).toBe(false)
    expect(houseRulesOn(undefined)).toBe(false)
  })

  it('appends the block to a user message when the switch is on, preserving every other byte', async () => {
    const session = headed('sess-on')
    grokOn(session)
    const original = userMessage('帮我把登录改好')
    const payload ={ agent:{ session }, messages: [original] }
    const decision = await harness().dispatch(payload)
    expect(decision.kind).toBe('enter')
    if (decision.kind !== 'enter') return
    expect(decision.messages).toHaveLength(1)
    const rewritten = decision.messages[0]!
    expect(rewritten.id).toBe(original.id)
    expect(rewritten.source).toBe(original.source)
    // The user's own words are a byte-identical prefix; the rule is one trailing block.
    expect(texts(rewritten)[0]).toBe('帮我把登录改好')
    expect(texts(rewritten)).toHaveLength(2)
    expect(texts(rewritten)[1]).toContain('动不动东西')
  })

  it('hands back the very same decision when the switch is off or never set', async () => {
    const plain = headed('sess-off')
    const message = userMessage('随便聊聊')
    const proposed ={ kind: 'enter' as const, messages: [message] }
    const payload ={ agent:{ session: plain }, messages: [message] }
    const untouched = await harness().dispatch(payload, async () => proposed)
    expect(untouched).toBe(proposed)

    const off = headed('sess-off-record')
    grokOff(off)
    const again ={ kind: 'enter' as const, messages: [message] }
    const second ={ agent:{ session: off }, messages: [message] }
    expect(await harness().dispatch(second, async () => again)).toBe(again)
  })

  it('skips a delegated child, whose user message is its parent prompt', async () => {
    const parent = headed('sess-parent')
    grokOn(parent)
    const header = {
      version: SESSION_FORMAT_VERSION, id: 'sess-child', createdAt: 0, isSeeded: false,
      origin: 'subagent', parentSession: 'sess-parent', delegationDepth: 1,
    }
    const child = Session.create('sess-child' as never, [], header as never)
    const message = userMessage('do the task')
    const proposed ={ kind: 'enter' as const, messages: [message] }
    const payload ={ agent:{ session: child }, messages: [message] }
    const result = await harness().dispatch(payload, async () => proposed)
    expect(result).toBe(proposed)
  })

  it('leaves a schedule or plugin message alone: only the operator words get the rule', async () => {
    const session = headed('sess-sources')
    grokOn(session)
    const schedule = userMessage('heartbeat prompt', 'schedule')
    const plugin = userMessage('plugin note', 'plugin')
    const payload ={ agent:{ session }, messages: [schedule, plugin] }
    const result = await harness().dispatch(payload)
    expect(result.kind).toBe('enter')
    if (result.kind !== 'enter') return
    expect(texts(result.messages[0]!)).toEqual(['heartbeat prompt'])
    expect(texts(result.messages[1]!)).toEqual(['plugin note'])
  })

  it('uses the live tool name from configuration', async () => {
    const session = headed('sess-rename')
    grokOn(session)
    const payload ={ agent:{ session }, messages: [userMessage('做点事')] }
    const result = await harness({ toolName: 'my_flow' }).dispatch(payload)
    expect(result.kind).toBe('enter')
    if (result.kind !== 'enter') return
    expect(texts(result.messages[0]!)[1]).toContain('my_flow')
  })

  it('withHouseRules appends exactly one block and keeps the message identity', () => {
    const message = userMessage('原文')
    const next = withHouseRules(message, 'RULE')
    expect(next.id).toBe(message.id)
    expect(next.content).toHaveLength(2)
    expect(texts(next)).toEqual(['原文', 'RULE'])
  })
})
