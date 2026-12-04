/**
 * Host surface of the settings page's configuration notice: one read-only HTTP route.
 *
 * Why a route and not a settings field (D-155): the page reads its data from
 * `settings/describe`, whose `user` layer is the stored document **projected through the
 * namespace's schema** (`projectForm` walks the schema's `dict`). A removed key is by
 * definition not in the schema, so it can never appear there — a banner that read
 * `entry.user` was correct code over data that does not exist. The plugin is the only
 * party that still sees the leftover (it is in the raw config the Host hands `apply()`),
 * so it publishes the list over its own route, which is the same mechanism the composer
 * switch (`src/mode-surface.ts`) and the upgrade card (`src/update-surface.ts`) already
 * use. No new dependency, no second source of truth: the list is read off the same
 * per-load set the load log drains.
 *
 * Read-only by construction: `GET` answers, everything else is refused with a 405 that
 * names the method. The route answers an **empty list** when the patch carries no
 * removed key, so the page's rule is one sentence — non-empty, render; empty, nothing.
 *
 * Optional in a composition, like its siblings: mounted only when `webServer` +
 * `connection` exist, and a Host without them gets one `warn` line instead of a failed
 * load, because a missing notice is not worth taking the settings page down for.
 */
import { resolveConnection, trustFenceRejection } from './connection-trust.js';
import { removedKeyWarning } from './config.js';
import { redactError } from './redact.js';
/** Exact Host route of the settings page's configuration notice. */
export const CONFIG_NOTICES_ROUTE_PATH = '/grok-workflow/config-notices';
/**
 * Methods this route answers.
 *
 * One method, because the notice is a fact about the load and nothing here writes.
 * Kept as a list so the `Allow` header on a 405 and the gate below cannot drift.
 */
export const CONFIG_NOTICES_ROUTE_METHODS = ['GET'];
/**
 * The body this route answers with.
 *
 * A stable shape instead of a bare array, so a page can tell "no leftovers" apart from
 * "an answer I do not understand" — and so a future field can be added without
 * changing what the current page reads.
 * @param keys - the removed keys still present in the patch.
 * @returns `{ ok: true, notices: [{ key, message }] }`.
 */
export function configNoticesBody(keys) {
    return { ok: true, notices: keys.map((key) => ({ key, message: removedKeyWarning(key) })) };
}
/**
 * Answer one browser request.
 *
 * Exported as the production-path test seam, like `handleModeRoute`: the tests drive
 * this exact handler with a real `IncomingMessage`-shaped request, so a hand-mocked
 * success cannot stand in for the transport.
 * @param deps - the leftover reader, the fence and the logger.
 * @param req - the request.
 * @param res - the response.
 */
export function handleConfigNoticesRoute(deps, req, res) {
    try {
        // The fence first: a cross-site or unauthenticated request must not read anything,
        // even a list of key names, and it answers with the fence's own status.
        const rejection = trustFenceRejection(deps.connection, req);
        if (rejection !== undefined) {
            res.statusCode = rejection;
            res.end();
            return;
        }
        const method = (req.method ?? 'GET').toUpperCase();
        if (!CONFIG_NOTICES_ROUTE_METHODS.includes(method)) {
            // A write, a DELETE or a HEAD reaching a read-only route is answered with the
            // method list, and the request that produced it is written down: that is the one
            // fact a later investigation cannot recover from the response alone.
            deps.logger?.warn?.(`grok-workflow config notices route refused ${method} ${typeof req.url === 'string' ? req.url : CONFIG_NOTICES_ROUTE_PATH}: `
                + 'this route only reads');
            res.setHeader('allow', CONFIG_NOTICES_ROUTE_METHODS.join(', '));
            sendJson(res, 405, { ok: false, code: 'notices/method', error: `${method} is not supported: read with GET` });
            return;
        }
        sendJson(res, 200, configNoticesBody(deps.leftovers()));
    }
    catch (error) {
        sendJson(res, 500, { ok: false, code: 'notices/internal', error: redactError(error) });
    }
}
/**
 * Mount the route when the composition has the services it needs.
 *
 * Lazy `ctx.inject` keeps the plugin loading unchanged in a headless profile with no
 * web server, and the registration is installed inside `effect`, so an unload withdraws
 * the route instead of leaving it answering for a plugin that is gone.
 * @param options - Host context plus the leftover reader.
 */
export function installConfigNoticesRoute(options) {
    const { ctx } = options;
    if (typeof ctx.inject !== 'function')
        return;
    const mount = (services, callback, guard) => {
        const inject = ctx.inject;
        inject(services, (child) => {
            if (guard !== undefined && !guard(child))
                return;
            callback(child);
        });
    };
    // DSH 0.2.3 builds its `connection` service from a `connection.authentication`
    // sub-service, and the service proxy refuses `this.authentication` unless the reading
    // fiber named that sub-service: the fence throws `cannot get property
    // "connection.authentication" without inject` and the route answers 500. 0.2.2 has no
    // such sub-service, so its first mount never fires and the second one takes over.
    let routeMounted = false;
    const mountRoute = (child) => {
        if (routeMounted)
            return;
        routeMounted = true;
        const webServer = child.webServer;
        if (webServer === undefined) {
            options.logger?.warn?.('grok-workflow config notices route not mounted: the Host composition has no webServer service, '
                + 'so the settings page cannot show which removed keys the patch still carries');
            return;
        }
        const connection = resolveConnection(child);
        child.effect?.(() => asDisposer(webServer.register({
            kind: 'exact',
            path: CONFIG_NOTICES_ROUTE_PATH,
            handler: (req, res) => handleConfigNoticesRoute({
                leftovers: options.leftovers,
                ...connection === undefined ? {} : { connection },
                ...options.logger === undefined ? {} : { logger: options.logger },
            }, req, res),
        })));
    };
    mount(['webServer', 'connection', 'connection.authentication'], mountRoute);
    mount(['webServer', 'connection'], (child) => {
        // A Host that provides no authentication sub-service (0.2.2) mounts here; 0.2.3
        // waits on the mount above, whose inject list the service proxy accepts.
        if (child.get?.('connection.authentication') !== undefined)
            return;
        mountRoute(child);
    });
}
/** Accept the Host's disposer of unknown shape, or nothing. */
function asDisposer(value) {
    return typeof value === 'function' ? value : undefined;
}
/** JSON response with `no-store`: the notice is a fact about this load. */
function sendJson(res, status, payload) {
    res.statusCode = status;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.end(JSON.stringify(payload));
}
//# sourceMappingURL=config-notices-surface.js.map