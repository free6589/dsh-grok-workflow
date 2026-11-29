/**
 * House rules: the long-term prompt rule a session carries while its workflow switch is on.
 *
 * The operator's complaint (2026-11-29, requirement §9) is that the switch used to be
 * decoration: turning it on changed nothing the model could see, so a session still had to
 * name `grok_workflow` out loud before multi-step work went through the plugin. The fix is
 * one fixed rule block appended to the user-authored message the model reads, for as long
 * as the switch is on. Turning the switch off removes the rule; the tool is then used only
 * when the user names it.
 *
 * **Why `agent/pre-step`.** It is the one admission point the Host gives this plugin for a
 * turn's model-facing text (the same seam `src/force-team.ts` uses). A `ctx.systemPrompt`
 * section is registered once at load and cannot read a session's toggle, so it cannot say
 * "on for this conversation, off for that one". The listener therefore appends one text
 * block to every user-authored message of an `enter` decision, and changes nothing else:
 * the message keeps its id, role, source and every existing block byte-for-byte, the batch
 * keeps its length and order, and a session whose switch is off is handed over as the very
 * same decision object.
 *
 * **The rule itself is a router, not an enforcement.** Three self-checks decide whether a
 * request is workflow work (touch things / more than one step / needs acceptance), and the
 * named forbidden list keeps multi-step work on this plugin's one road instead of the
 * built-in team collaboration, the shared task board or a bare subagent. Nothing here can
 * stop a model that ignores the rule — the Host gives a plugin no tool-call veto — which is
 * why `src/external.ts` also watches the session afterwards and records a violation when a
 * foreign child works while the switch is on (see `PROGRESS_VIOLATION` in `src/records.ts`).
 *
 * **A child is not the user.** A delegated session's "user" message is the prompt its parent
 * wrote; appending the rule there would nest the rule under a workflow that already follows
 * it. The listener skips every delegated session, the same rule the narrow heartbeat
 * listener and the forced-team route apply.
 *
 * @module dsh-grok-workflow/house-rules
 */
import { readModeRecord } from './mode.js';
import { isUserAuthoredSource } from './user-source.js';
import { isDelegatedSession, languageOf, messageText } from './force-team.js';
import { redactError } from './redact.js';
/**
 * The fixed rule block, Chinese.
 *
 * The three checks are the operator's own three questions, in the operator's order. The
 * routing sentence is deliberately asymmetric: a "yes" is a hard requirement, an "all no"
 * is a plain answer, and "unsure" goes to the workflow because a background run costs less
 * than a bypass. The forbidden list names the three ways a session used to leave the road.
 * @param toolName - the live tool name (`config.toolName`), so a renamed tool stays named.
 * @returns the block, as one multi-line string.
 */
export function houseRuleTextZh(toolName) {
    return [
        '【家规 · 这个会话的工作流开关是开的】',
        '每一轮先过三条自查，再决定怎么答：',
        '1. 动不动东西？要改文件、代码、配置，或调用外部服务吗？',
        '2. 超不超过一步？要拆任务、派工人、或跑一阵吗？',
        '3. 要不要验收？要对账、上真机、或发版吗？',
        '三条里有一条「是」→ 必须走' + toolName + ' 后台跑，不许自己一步步做完。',
        '三条全「否」→ 直接聊，别开工作流。',
        '拿不准 → 走' + toolName + '：后台不碍事，绕开比走错贵。',
        '禁走名单：自带团队协作、共享任务板、裸子代理，一律不许用；多步活儿只有' + toolName + ' 一条路。',
    ].join('\n');
}
/** The same rule block, English, with the same three checks in the same order. */
export function houseRuleTextEn(toolName) {
    return [
        '[House rule · this session\'s workflow switch is on]',
        'Before answering, run three checks:',
        '1. Does it touch things? Files, code, configuration, or an external service?',
        '2. Is it more than one step? Split tasks, dispatch workers, or run for a while?',
        '3. Does it need acceptance? Reconciliation, a real-machine run, or a release?',
        'Any "yes" → it must run through ' + toolName + ' in the background; do not work through it step by step yourself.',
        'All "no" → just answer; do not open a workflow.',
        'Unsure → use ' + toolName + ': a background run costs nothing, and bypassing costs more than choosing wrong.',
        'Forbidden: the built-in team collaboration, the shared task board, and bare subagents. Multi-step work has exactly one road: ' + toolName + '.',
    ].join('\n');
}
/** The rule block for one language. */
export function houseRuleText(toolName, lang) {
    return lang === 'zh' ? houseRuleTextZh(toolName) : houseRuleTextEn(toolName);
}
/**
 * Whether this session carries the house rules.
 *
 * Only the session's **own** toggle record counts — not the deployment default. The
 * composer switch and `/grok status` already report a session with no record as "not set
 * yet", and the house rules must agree with the switch the user is looking at: a default
 * that says "on" must not silently attach a rule the pill denies. An unreadable session
 * answers false rather than guessing, because injecting a rule into a conversation that
 * never opted in is the mistake this listener cannot undo.
 * @param session - the session whose toggle is read.
 * @returns true only for an explicit per-session `enabled: true`.
 */
export function houseRulesOn(session) {
    return readModeRecord(session)?.enabled === true;
}
/**
 * The same message with the rule appended as one more text block.
 *
 * A shallow copy whose only difference is the trailing block: identity (`id`, `role`,
 * `source`) and every existing block stay byte-for-byte, so the loop commits this message
 * instead of the one it claimed and the transcript gains no second row.
 * @param message - the claimed user message.
 * @param text - the rule block for that message's language.
 * @returns the message the step should enter with.
 */
export function withHouseRules(message, text) {
    return {
        ...message,
        content: [...message.content, { type: 'text', text }],
    };
}
/** Whatever a batch element really is, read as a message or as nothing. */
function asMessage(value) {
    if (value === null || typeof value !== 'object')
        return undefined;
    const candidate = value;
    if (!Array.isArray(candidate.content))
        return undefined;
    return value;
}
/**
 * Install the house-rule listener for the life of the plugin.
 *
 * Always registered: the switch is per-session durable state that can change between
 * turns, so there is no load-time switch that could decide this once. A session whose
 * switch is off (or that never wrote one) is handed the same decision object it proposed,
 * which is what makes "off attaches nothing" observable rather than promised.
 * @param input - context, logger and the configuration reader.
 * @returns the disposer cordis already owns.
 */
export function installHouseRules(input) {
    const { ctx, logger } = input;
    if (typeof ctx.on !== 'function')
        return () => { };
    const host = ctx;
    /** The live configuration, degrading to the load-time snapshot. */
    const scope = () => {
        if (input.readConfig === undefined)
            return input.config;
        try {
            return input.readConfig();
        }
        catch {
            return input.config;
        }
    };
    const handle = async (payload, next) => {
        const decision = await next();
        // Only an `enter` carries a batch; a downstream listener's `reject` is returned as the
        // same object, untouched.
        if (decision === null || decision === undefined || decision.kind !== 'enter')
            return decision;
        const session = payload.agent?.session;
        if (isDelegatedSession(session))
            return decision;
        let on;
        try {
            on = houseRulesOn(session);
        }
        catch (error) {
            logger.warn('house rules: could not read this session\'s mode toggle, passing the turn through: ' + redactError(error));
            return decision;
        }
        if (!on)
            return decision;
        const toolName = scope().toolName;
        const messages = Array.isArray(decision.messages) ? decision.messages : [];
        let changed = false;
        const rewritten = messages.map((raw) => {
            const message = asMessage(raw);
            // Only the user's own words: a schedule delivery is an automation prompt, not a turn
            // this rule was written for, and a plugin-source message is not the operator speaking.
            if (message === undefined || !isUserAuthoredSource(message.source))
                return raw;
            changed = true;
            return withHouseRules(message, houseRuleText(toolName, languageOf(messageText(message))));
        });
        return changed ? { ...decision, messages: rewritten } : decision;
    };
    const dispose = host.on('agent/pre-step', handle);
    return typeof dispose === 'function' ? dispose : () => { };
}
//# sourceMappingURL=house-rules.js.map