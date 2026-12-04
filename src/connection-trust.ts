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
 * Outcome of admitting one request: the Peer it speaks for, or the status refusing it.
 *
 * Both members are optional because the helper only reads `rejection`; a real admission
 * carries exactly one of the two, and a shape carrying neither is treated as admitted.
 */
export interface ConnectionAdmission {
  /** HTTP status refusing the request; absent when the request was admitted. */
  readonly rejection?: number | undefined
  /** The admitted request's Peer; absent when the request was refused. */
  readonly peer?: unknown
}

/**
 * The trust fence slice the plugin's routes ask for a rejection.
 *
 * Both members are optional because which one a Host has depends on its DSH release; a
 * service carrying neither is treated as "no fence configured" and lets the request through,
 * which is the same behaviour a Host without the service at all already gets.
 */
export interface ConnectionTrustFence {
  /** DSH 0.2.2 form: the status, or undefined when the request may proceed. */
  requestRejection?(request: unknown): number | undefined
  /** DSH 0.2.3 form: the admission carrying either a Peer or a rejection status. */
  admit?(request: unknown): ConnectionAdmission | undefined
}

/**
 * Ask the Host's trust fence for the status that should refuse one request.
 *
 * @param connection - the Host `connection` service, absent on a Host without one.
 * @param request - the incoming request the fence inspects (its headers, and for some
 *   carriers its method and URL).
 * @returns the HTTP status refusing the request, or undefined when it may proceed.
 */
export function trustFenceRejection(
  connection: ConnectionTrustFence | undefined,
  request: unknown,
): number | undefined {
  if (connection === undefined) return undefined
  const legacy = connection.requestRejection
  if (typeof legacy === 'function') return legacy.call(connection, request)
  const admission = connection.admit?.(request)
  return admission?.rejection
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
export function resolveConnection<Service>(
  context: { readonly get?: ((name: string) => unknown) | undefined; readonly connection?: Service | undefined },
): Service | undefined {
  if (typeof context.get === 'function') return context.get('connection') as Service | undefined
  return context.connection
}
