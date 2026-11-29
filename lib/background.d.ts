/**
 * Background run registry (requirement §8: `grok_workflow` only runs in the background).
 *
 * The tool used to own the whole run: `execute()` awaited `runWorkflow`, so the
 * conversation was busy for the entire run (a measured 12½ minutes) and the user
 * could not say anything else. The contract is now one mode only — the tool admits
 * a run, hands back a run number immediately, and the run continues on the plugin's
 * own lifetime (`ActiveState.controller`). There is no foreground variant to choose
 * from.
 *
 * What this module owns, and why it is a separate module:
 *
 * - **The run number.** It is minted here, before the engine has a run id of its
 *   own, because "return immediately" cannot wait for `workflowEngine.start` to
 *   finish its planner phase. The engine id is attached later, when known.
 * - **The result.** `runWorkflow` still resolves with a validated `RunOutcome`;
 *   this registry holds it so the query tool can answer after the turn is gone.
 *   Retention is bounded: finished runs beyond the window are dropped, so a
 *   long-lived profile cannot accumulate reports forever.
 * - **Cancellation.** A run is cancelled by the plugin disposer (through
 *   `state.controller`), never by the turn that started it — that is the whole
 *   point of background mode. `shutdown()` marks whatever is still live as
 *   cancelled and clears the registry, so an unloaded plugin leaves no ownerless
 *   record behind and a pending query cannot hang on a dead run.
 *
 * The registry never throws into the run: a rejection is recorded as the run's
 * error, which is what makes a failed admission queryable instead of lost.
 */
import type { RunOutcome } from './run.js';
import type { FinalStatus, WorkflowReport } from './types.js';
/** How many finished runs stay queryable. Active runs are never dropped. */
export declare const FIXED_BACKGROUND_RETENTION = 20;
/** `running` until the run settles, then the report's own verdict. */
export type BackgroundRunStatus = 'running' | FinalStatus;
/** What the query tool reads: one run, whether it is still going or already done. */
export interface BackgroundRunView {
    /** The run number the admission handed back; the key every later query uses. */
    runId: string;
    status: BackgroundRunStatus;
    /** ISO timestamp of admission. */
    startedAt: string;
    /** Wall-clock milliseconds since admission (frozen once settled). */
    elapsedMs: number;
    /** The objective as the caller sent it, bounded by the input limit already. */
    objective: string;
    /** The conversation that owns the run, when the agent exposed one. */
    sessionId?: string;
    /** The validated report, present only after the run settled with one. */
    report?: WorkflowReport;
    /**
     * Why the run produced no report (a refused admission, a start failure).
     * A settled run with a report never carries this: the report's `errors` are
     * the account there, and two accounts would let a reader pick the kinder one.
     */
    error?: string;
    /** True when the plugin unloaded while this run was live. */
    cancelled?: boolean;
}
/** What an admission needs to know before the run starts. */
export interface BackgroundAdmission {
    sessionId: string;
    objective: string;
}
/** One registry per plugin instance, created with the lifetime state. */
export declare class BackgroundRuns {
    private readonly records;
    private seq;
    private readonly retention;
    constructor(retention?: number);
    /**
     * Admit one run and start it detached.
     *
     * `start` is invoked synchronously, so admission work that happens before the
     * first `await` inside `runWorkflow` (capacity, unload) is already accounted
     * for by the time this returns; the caller's capacity pre-check is what turns
     * those into a thrown tool error instead of a phantom run number.
     * @param admission - session and objective the run belongs to.
     * @param start - the real run, usually `() => runWorkflow({...})`.
     * @returns the immediate view: a run number and `running`.
     */
    admit(admission: BackgroundAdmission, start: () => Promise<RunOutcome>): BackgroundRunView;
    /** The detached body: never throws, always settles the record once. */
    private run;
    /** Drop the oldest finished records past the retention window. */
    private prune;
    /**
     * Read one run.
     * @param runId - the run number from the admission.
     * @returns the view, or `undefined` when no such run is retained.
     */
    view(runId: string): BackgroundRunView | undefined;
    /** Every retained run: live ones first, then the most recently finished. */
    list(): BackgroundRunView[];
    /**
     * Wait up to `waitMs` for one run to settle, then answer with its view.
     *
     * This is the query tool's opt-in wait: the run is still background work, and a
     * caller that does not want to poll can ask for a bounded wait instead. The
     * timer is cleared when the run settles first, so a fake-timer test that
     * asserts on the remaining timer count is not tripped by a parked wait.
     * @param runId - the run number.
     * @param waitMs - maximum wait; `0` reads without waiting.
     * @returns the view, or `undefined` when the run is unknown.
     */
    wait(runId: string, waitMs: number): Promise<BackgroundRunView | undefined>;
    /**
     * Close the registry with the plugin: whatever is still live is marked
     * cancelled and every record is dropped.
     *
     * The cancellation itself is the disposer's job (`state.controller.abort()`
     * plus `run.cancel()` for started runs); this only makes the registry tell the
     * truth afterwards and releases any query waiting on a run that will never
     * settle under this instance.
     */
    shutdown(): void;
    /** How many runs are still live; read by diagnostics only. */
    get activeCount(): number;
    private viewOf;
}
//# sourceMappingURL=background.d.ts.map