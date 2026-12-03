/**
 * Write-path conflict detection for parallel tasks (U-4, D-009).
 *
 * The workflow engine gives every child the **same** working directory (E-1x: there
 * is no per-child `cwd`), so two tasks that write the same file can corrupt each
 * other. The plan therefore declares `writesPaths` per task, and the scheduler
 * serializes overlapping tasks while keeping the rest parallel.
 *
 * Three states matter and are deliberately distinct:
 *
 * | declaration | meaning | scheduling |
 * | --- | --- | --- |
 * | `['src/a.ts']` | known writes | parallel with tasks whose paths do not overlap |
 * | `[]` | declares it writes nothing | parallel with everything |
 * | absent / invalid | unknown | treated as conflicting (conservative) |
 *
 * A planner that never emits the field at all leaves every task unknown; in that
 * case alone the scheduler keeps the ordinary `maxConcurrency` rule, because
 * serializing everything would be a pure slowdown with no information behind it
 * (documented trade-off, ROADMAP §11).
 */
/** Longest single path accepted from a plan, and the most paths per task. */
export const WRITE_PATH_LIMITS = {
    items: 16,
    chars: 300,
    /** How many distinct paths one task may hold; a plan is rejected above this. */
    total: 64,
};
/**
 * Normalize a declared path's lexical shape without changing its spelling.
 *
 * Backslashes become separators, `.` segments vanish, `..` pops the previous
 * segment, and repeated/trailing separators go away. File-name case is
 * preserved: this value is also handed to workers and checked against the real
 * filesystem, where turning `ReadMe.md` into `readme.md` breaks on a
 * case-sensitive disk. Case folding belongs only in {@link pathsOverlap}, where
 * it keeps scheduling conservative on every filesystem type.
 * @param raw - declared path.
 * @returns The normal form, or `undefined` when nothing usable remains (which the
 *   caller must treat as "unknown") — except `''`, which is returned for the tree
 *   root, a real location that overlaps everything.
 */
export function normalizeWritePath(raw) {
    const text = raw.trim().replace(/\\/g, '/');
    if (text === '')
        return undefined;
    const absolute = text.startsWith('/');
    const parts = [];
    for (const segment of text.split('/')) {
        if (segment === '' || segment === '.')
            continue;
        if (segment === '..') {
            // Popping past the declared root keeps the path at the root: `a/../../b`
            // and `../b` both mean "b relative to above the tree", so comparing them as
            // equal is the conservative choice.
            if (parts.length > 0)
                parts.pop();
            continue;
        }
        parts.push(segment);
    }
    if (parts.length === 0)
        return absolute ? '/' : '.';
    return (absolute ? '/' : '') + parts.join('/');
}
/**
 * Whether two normalized paths denote the same file or a directory prefix of one
 * another.
 *
 * Prefix matching is segment-wise, so `/a/bc` does not overlap `/a/b`. A root
 * path (`/` or `.`) overlaps everything, because it is every other path's prefix.
 * @param left - normalized path.
 * @param right - normalized path.
 * @returns True when the two tasks must not run at the same time.
 */
export function pathsOverlap(left, right) {
    // Compare case-insensitively for safe serialization across filesystem types,
    // while leaving the path spelling itself untouched for workers and realpath.
    const a = left.toLowerCase();
    const b = right.toLowerCase();
    if (a === b)
        return true;
    if (a === '/' || a === '.' || b === '/' || b === '.')
        return true;
    const prefix = (shorter, longer) => {
        const base = shorter.endsWith('/') ? shorter : `${shorter}/`;
        return longer.startsWith(base);
    };
    return prefix(a, b) || prefix(b, a);
}
/**
 * Normalize one task's declaration.
 * @param raw - the plan value, of unknown shape.
 * @returns `undefined` for unknown/invalid, `[]` for "writes nothing", otherwise
 *   the deduplicated normal paths.
 */
export function normalizeWritesPaths(raw) {
    if (raw === undefined || raw === null)
        return undefined;
    if (!Array.isArray(raw))
        return undefined;
    if (raw.length > WRITE_PATH_LIMITS.items)
        return undefined;
    const out = [];
    for (const item of raw) {
        if (typeof item !== 'string')
            return undefined;
        const trimmed = item.trim();
        if (trimmed.length > WRITE_PATH_LIMITS.chars)
            return undefined;
        if (trimmed === '')
            continue;
        const normalized = normalizeWritePath(trimmed);
        if (normalized === undefined)
            continue;
        if (!out.includes(normalized))
            out.push(normalized);
    }
    return out;
}
/**
 * Whether two tasks may not run at the same time.
 * @param left - one task's declaration (`undefined` = unknown).
 * @param right - the other task's declaration.
 * @returns True when the pair must be serialized.
 */
export function tasksConflict(left, right) {
    // Unknown means "could write anything", so it conflicts with every other task —
    // including another unknown one, because two unknown writers can still collide.
    if (left === undefined || right === undefined)
        return true;
    if (left.length === 0 || right.length === 0)
        return false;
    for (const a of left) {
        for (const b of right) {
            if (pathsOverlap(a, b))
                return true;
        }
    }
    return false;
}
/**
 * Whether a plan carries any usable declaration at all.
 *
 * When it does not, the scheduler keeps the ordinary concurrency rule: with no
 * information, serializing every task would only cost time (see the module note).
 * @param declarations - every task's declaration, in plan order.
 * @returns True when at least one task declared a known path.
 */
export function hasDeclaredPaths(declarations) {
    return declarations.some(entry => entry !== undefined);
}
//# sourceMappingURL=paths.js.map