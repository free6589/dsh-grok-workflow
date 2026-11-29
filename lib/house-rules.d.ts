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
import type { Session } from '@deepseek-ai/dsh-session';
import type { UserMessage } from '@deepseek-ai/dsh-llm';
import type { ResolvedConfig } from './types.js';
/** Language of one injected rule block: the language of the message it rides on. */
export type HouseRuleLang = 'zh' | 'en';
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
export declare function houseRuleTextZh(toolName: string): string;
/** The same rule block, English, with the same three checks in the same order. */
export declare function houseRuleTextEn(toolName: string): string;
/** The rule block for one language. */
export declare function houseRuleText(toolName: string, lang: HouseRuleLang): string;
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
export declare function houseRulesOn(session: Session | undefined): boolean;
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
export declare function withHouseRules(message: UserMessage, text: string): UserMessage;
/** Payload shape of one `agent/pre-step` dispatch (only the fields read here). */
export interface HouseRulePayload {
    agent?: {
        session?: Session;
    } | undefined;
    messages?: UserMessage[] | undefined;
}
/** Dependencies of the listener. */
export interface HouseRuleInput {
    /**
     * Host context; only `on` is used. Typed as `unknown` for the same reason the
     * forced-team listener does: cordis's `on` is a generic overload over its own event map.
     */
    ctx: {
        on?: unknown;
    };
    logger: {
        warn(message: string): void;
    };
    /** Load-time configuration, and the fallback a broken live read degrades to. */
    config: ResolvedConfig;
    /** Live configuration reader; omitted means the load-time snapshot is final. */
    readConfig?: (() => ResolvedConfig) | undefined;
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
export declare function installHouseRules(input: HouseRuleInput): () => void;
//# sourceMappingURL=house-rules.d.ts.map