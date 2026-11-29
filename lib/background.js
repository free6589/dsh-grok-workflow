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
import { redactError } from './redact.js';
/** How many finished runs stay queryable. Active runs are never dropped. */
export const FIXED_BACKGROUND_RETENTION = 20;
/** One registry per plugin instance, created with the lifetime state. */
export class BackgroundRuns {
    records = new Map();
    seq = 0;
    retention;
    constructor(retention = FIXED_BACKGROUND_RETENTION) {
        this.retention = Math.max(1, Math.trunc(retention));
    }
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
    admit(admission, start) {
        const runId = `wfg-${++this.seq}`;
        let resolveDone;
        const done = new Promise(resolve => { resolveDone = resolve; });
        const record = {
            runId,
            sessionId: admission.sessionId,
            objective: admission.objective,
            startedAtMs: Date.now(),
            settled: false,
            cancelled: false,
            done,
            resolveDone,
            promise: Promise.resolve(),
        };
        this.records.set(runId, record);
        record.promise = this.run(record, start);
        return this.viewOf(record);
    }
    /** The detached body: never throws, always settles the record once. */
    async run(record, start) {
        try {
            const outcome = await start();
            record.outcome = outcome;
        }
        catch (error) {
            record.error = redactError(error);
        }
        finally {
            record.settled = true;
            record.finishedAtMs = Date.now();
            // A shutdown may have removed the record while this run was settling; the
            // record still resolves its own promise so a waiter is released.
            record.resolveDone();
            this.prune();
        }
    }
    /** Drop the oldest finished records past the retention window. */
    prune() {
        const finished = [...this.records.values()].filter(record => record.settled);
        if (finished.length <= this.retention)
            return;
        finished
            .sort((left, right) => (left.finishedAtMs ?? 0) - (right.finishedAtMs ?? 0))
            .slice(0, finished.length - this.retention)
            .forEach(record => this.records.delete(record.runId));
    }
    /**
     * Read one run.
     * @param runId - the run number from the admission.
     * @returns the view, or `undefined` when no such run is retained.
     */
    view(runId) {
        const record = this.records.get(runId);
        return record === undefined ? undefined : this.viewOf(record);
    }
    /** Every retained run: live ones first, then the most recently finished. */
    list() {
        return [...this.records.values()]
            .sort((left, right) => {
            if (left.settled !== right.settled)
                return left.settled ? 1 : -1;
            return right.startedAtMs - left.startedAtMs;
        })
            .map(record => this.viewOf(record));
    }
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
    async wait(runId, waitMs) {
        const record = this.records.get(runId);
        if (record === undefined)
            return undefined;
        if (record.settled || waitMs <= 0)
            return this.viewOf(record);
        let timer;
        try {
            await Promise.race([
                record.done,
                new Promise(resolve => {
                    timer = setTimeout(resolve, waitMs);
                    timer.unref?.();
                }),
            ]);
        }
        finally {
            if (timer !== undefined)
                clearTimeout(timer);
        }
        return this.viewOf(record);
    }
    /**
     * Close the registry with the plugin: whatever is still live is marked
     * cancelled and every record is dropped.
     *
     * The cancellation itself is the disposer's job (`state.controller.abort()`
     * plus `run.cancel()` for started runs); this only makes the registry tell the
     * truth afterwards and releases any query waiting on a run that will never
     * settle under this instance.
     */
    shutdown() {
        for (const record of this.records.values()) {
            if (record.settled)
                continue;
            record.cancelled = true;
            record.settled = true;
            record.finishedAtMs = Date.now();
            record.resolveDone();
        }
        this.records.clear();
    }
    /** How many runs are still live; read by diagnostics only. */
    get activeCount() {
        let count = 0;
        for (const record of this.records.values())
            if (!record.settled)
                count += 1;
        return count;
    }
    viewOf(record) {
        const end = record.finishedAtMs ?? Date.now();
        const view = {
            runId: record.runId,
            status: record.settled
                ? record.outcome === undefined ? 'failed' : record.outcome.report.status
                : 'running',
            startedAt: new Date(record.startedAtMs).toISOString(),
            elapsedMs: Math.max(0, end - record.startedAtMs),
            objective: record.objective,
            ...record.sessionId === '' ? {} : { sessionId: record.sessionId },
            ...record.cancelled ? { cancelled: true } : {},
        };
        if (record.outcome !== undefined)
            view.report = record.outcome.report;
        else if (record.error !== undefined)
            view.error = record.error;
        return view;
    }
}
//# sourceMappingURL=background.js.map