/**
 * Host/Origin + browser-auth trust fence, spelled for both DSH releases the plugin runs on.
 *
 * Why this module exists: the four HTTP routes (`config-notices-surface`, `loop-surface`,
 * `mode-surface`, `update-surface`) all ask the Host `connection` service whether a request
 * may reach them. DSH 0.2.2 exposed that answer as `connection.requestRejection(request)`;
 * DSH 0.2.3 removed that method and kept only `connection.admit(request)`, which 0.2.2
 * already had. The removed method was itself a thin wrapper — 0.2.2's implementation was
 * `"rejection" in admission ? admission.rejection : undefined` over its own `admit()` — so
 * the same status is reachable on both releases, just by a different name.
 *
 * Prefer the legacy method when the Host still offers it: that keeps a 0.2.2 Host on exactly
 * the code path it shipped with. Fall back to `admit()` for 0.2.3+, whose rejection union
 * also carries 503 alongside 401/403.
 *
 * The type stays structural on purpose. Each surface declares only the service slice it
 * touches, the plugin never imports a DSH connection package, and a Host whose shape differs
 * again in a later release still type-checks as long as it carries either member.
 */
/**
 * Ask the Host's trust fence for the status that should refuse one request.
 *
 * @param connection - the Host `connection` service, absent on a Host without one.
 * @param request - the incoming request the fence inspects (its headers, and for some
 *   carriers its method and URL).
 * @returns the HTTP status refusing the request, or undefined when it may proceed.
 */
export function trustFenceRejection(connection, request) {
    if (connection === undefined)
        return undefined;
    const legacy = connection.requestRejection;
    if (typeof legacy === 'function')
        return legacy.call(connection, request);
    const admission = connection.admit?.(request);
    return admission?.rejection;
}
/**
 * Resolve the Host `connection` service from a Context that may refuse the property read.
 *
 * DSH 0.2.3 builds its `connection` service from a `connection.authentication` sub-service,
 * and a child fiber admitted for only `webServer` + `connection` is not admitted for that
 * sub-service name. Reading `child.connection` then goes through the Context proxy's inject
 * check and throws `cannot get property "connection.authentication" without inject`, which
 * takes the whole route down with a 500. `ctx.get(name)` reads the same value straight from
 * the service store without that admission, and is the supported way for a route to reach a
 * service whose own construction depends on a name the caller never named.
 *
 * Falls back to the property only when the Context has no `get`, which is the shape a test
 * harness or a Host older than `ctx.get` presents.
 *
 * @param context - the child Context the route is mounted on.
 * @returns the connection service, or undefined when this Host provides none.
 */
export function resolveConnection(context) {
    if (typeof context.get === 'function')
        return context.get('connection');
    return context.connection;
}
//# sourceMappingURL=connection-trust.js.map