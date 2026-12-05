/**
 * The workflow master switch's Host surface (`POST /dsh-workflow/mode`).
 *
 * What this file owns, and why each assertion is here rather than in
 * `test/command.spec.ts`:
 * - `src/mode.ts` owns the durable record (`test/mode.spec.ts`) and the command owns
 *   the typed path. Neither of those can prove the *button* path, which is a browser
 *   request with no acting Agent: this route must write the same record, answer the
 *   read-back, and report the live `workflowDefault` fallback when no record exists.
 * - The integration case below is the one fact spanning two modules: a switch set off
 *   through this route is what the block intake's admission rule reads on the next
 *   tool call. Since M3.3 deleted the front desk, that rule is the record's only
 *   reader — which is the "no second source" acceptance in executable form.
 *
 * No model, no network, no timers: the request pair is a `Readable` plus a small
 * response recorder, and the session store is a map over real `Session` objects.
 */
import { Readable } from 'node:stream'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Session } from '@deepseek-ai/dsh-session'
import { Session as SessionClass } from '@deepseek-ai/dsh-session'
import { workflowCommand } from '../src/command.js'
import { readModeRecord } from '../src/mode.js'
import { canAcceptBlock } from '../src/user-source.js'
import { handleModeRoute, installModeRoute, MODE_ROUTE_PATH } from '../src/mode-surface.js'
import type { ModeHostContext, ModeRouteDeps, ModeState } from '../src/mode-surface.js'

/* ------------------------------------------------------------- transport -- */

interface FakeResponse {
  statusCode: number
  headers: Record<string, string>
  setHeader(name: string, value: string): void
  end(chunk?: string): void
  readonly body: string
}

function fakeResponse(): FakeResponse {
  const chunks: string[] = []
  return {
    statusCode: 0,
    headers: {},
    setHeader(name, value) { this.headers[name] = value },
    end(chunk) { if (chunk !== undefined) chunks.push(chunk) },
    get body() { return chunks.join('') },
  }
}

function fakeRequest(method: string, body?: unknown, url?: string): never {
  const payload = body === undefined
    ? []
    : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))]
  const stream = Readable.from(payload)
  return Object.assign(stream, {
    method,
    headers: {},
    url: url ?? MODE_ROUTE_PATH,
    destroy: () => {},
  }) as never
}

/* ---------------------------------------------------------------- fixtures -- */

const SESSION = '7f2c5b64-1111-2222-3333-444455556666'
const OTHER_SESSION = '9a1db8e2-aaaa-bbbb-cccc-ddddeeeeffff'

function session(id = SESSION): Session {
  return SessionClass.create(id as never)
}

/** A live-session lookup over an explicit list; `undefined` proves the miss path. */
function storeOf(sessions: readonly Session[]): { get(id: string): Session | undefined } {
  return { get: (id: string) => sessions.find(candidate => String(candidate.id) === id) }
}

function deps(
  sessions: readonly Session[],
  fallback = true,
  extra: Partial<ModeRouteDeps> = {},
): ModeRouteDeps {
  return { sessions: storeOf(sessions), fallback: () => fallback, ...extra }
}

async function call(
  routeDeps: ModeRouteDeps,
  method: string,
  body?: unknown,
  url?: string,
): Promise<{ status: number; body: string; json: Record<string, unknown> | undefined; response: FakeResponse }> {
  const response = fakeResponse()
  await handleModeRoute(routeDeps, fakeRequest(method, body, url), response as never)
  let json: Record<string, unknown> | undefined
  try {
    json = JSON.parse(response.body) as Record<string, unknown>
  } catch {
    json = undefined
  }
  return { status: response.statusCode, body: response.body, json, response }
}

function modeOf(result: { json: Record<string, unknown> | undefined }): ModeState {
  const mode = result.json?.mode
  expect(mode).toBeTypeOf('object')
  return mode as ModeState
}

/* ------------------------------------------------------------------ reads -- */

describe('switch status: one record, and the live fallback when there is none', () => {
  it('reports the deployment default when the session has no record', async () => {
    const target = session()
    const on = await call(deps([target], true), 'POST', { action: 'status', sessionId: SESSION })
    expect(on.status).toBe(200)
    expect(on.json).toMatchObject({ ok: true, action: 'status' })
    expect(modeOf(on)).toEqual({
      enabled: true,
      source: 'default',
      setBy: null,
      turn: null,
      workflowMode: null,
      fallback: true,
    })
    // Reading never writes: the session's log still has no mode record.
    expect(readModeRecord(target)).toBeUndefined()

    const off = await call(deps([target], false), 'POST', { action: 'status', sessionId: SESSION })
    expect(modeOf(off)).toMatchObject({ enabled: false, source: 'default', fallback: false })
  })

  it('reports the record over the fallback, in both directions', async () => {
    const target = session()
    await call(deps([target], true), 'POST', { action: 'set', sessionId: SESSION, enabled: false })
    const read = await call(deps([target], true), 'POST', { action: 'status', sessionId: SESSION })
    expect(modeOf(read)).toMatchObject({
      enabled: false,
      source: 'record',
      setBy: 'switch:mode',
      fallback: true,
    })

    await call(deps([target], false), 'POST', { action: 'set', sessionId: SESSION, enabled: true })
    const again = await call(deps([target], false), 'POST', { action: 'status', sessionId: SESSION })
    expect(modeOf(again)).toMatchObject({ enabled: true, source: 'record', fallback: false })
  })

  it('leaves another session\'s switch untouched', async () => {
    const first = session(SESSION)
    const second = session(OTHER_SESSION)
    await call(deps([first, second], true), 'POST', { action: 'set', sessionId: SESSION, enabled: false })
    const secondRead = await call(deps([first, second], true), 'POST', { action: 'status', sessionId: OTHER_SESSION })
    expect(modeOf(secondRead)).toMatchObject({ enabled: true, source: 'default' })
    expect(readModeRecord(second)).toBeUndefined()
  })
})

/* ----------------------------------------------------- the browser's words -- */

/**
 * The switch's own copy, out of the shipped bundle, with no component rendered.
 *
 * The same `window.__ModuleLoader__` load the page does, plus a stub React: this file only
 * asks `DSH_WORKFLOW_MODE.text` for one line, which is the function the button's state
 * line calls. `test/client.spec.ts` owns everything else about that half of the bundle.
 */
function loadDisplayCopy(): { text: (t: (key: string) => string, state: Record<string, unknown>) => string, translate: (locale: string, key: string) => string } {
  const source = readFileSync(new URL('../src/client/index.js', import.meta.url), 'utf8')
  let registration: { id: string, factory: (require: (id: string) => unknown) => Record<string, any> } | undefined
  const record = globalThis as unknown as { window?: { __ModuleLoader__?: { load(spec: never): void } } | undefined }
  const previous = record.window
  record.window = { __ModuleLoader__: { load: (spec) => { registration = spec } } }
  try {
    new Function(source)()
  } finally {
    record.window = previous
  }
  expect(registration?.id).toBe('dsh-workflow')
  const react = {
    createElement: () => null,
    useState: (value: unknown) => [value, () => {}],
    useEffect: () => {},
    useRef: (value: unknown) => ({ current: value }),
    useMemo: (factory: () => unknown) => factory(),
    useSyncExternalStore: () => undefined,
  }
  const bundle = registration!.factory((id) => {
    if (id === 'react') return react
    throw new Error(`the bundle must not require ${id} at load time`)
  })
  return {
    text: bundle['DSH_WORKFLOW_MODE'].text,
    translate: (locale, key) => bundle['DSH_WORKFLOW_INTERNALS'].translate(locale, key),
  }
}

/**
 * The one place this plugin's two surfaces are *supposed* to disagree.
 *
 * The route answers what is **effective** — the session's record, or the deployment default
 * when the session has none, which is what `/workflow status` and the settings page report. The
 * button in the message box reports what **this session decided**, so a session that never
 * ran `/workflow` shows "not set yet" even while `workflowDefault: on` makes the route answer
 * `enabled: true`.
 *
 * That divergence is D-154 and it is the fix, not a bug: the block intake refuses a block in
 * exactly that session (`canAcceptBlock` reads the record, never the default), so a switch
 * reading "on" was promising work the intake then refused. Anything that makes the two
 * sides "agree" here re-opens that defect — read
 * `.rsi/evidence/switch-default-state-2026-11-25/` before touching it.
 */
describe('the switch and the route disagree on purpose: effective value vs the session\'s own record (D-154)', () => {
  it('answers {enabled:true, source:"default"} and displays "not set yet" for one unrecorded session', async () => {
    const target = session()
    const answer = await call(deps([target], true), 'POST', { action: 'status', sessionId: SESSION })
    expect(answer.status).toBe(200)
    // The answer side, unchanged to the byte: the effective value plus where it came from.
    expect(modeOf(answer)).toEqual({
      enabled: true,
      source: 'default',
      setBy: null,
      turn: null,
      workflowMode: null,
      fallback: true,
    })
    expect(readModeRecord(target)).toBeUndefined()

    // The display side, from the shipped bundle: the same payload the browser receives,
    // rendered as the switch's state line — and it does not say on.
    const display = loadDisplayCopy()
    for (const locale of ['zh', 'en']) {
      const t = (key: string) => display.translate(locale, key)
      const line = display.text(t, { phase: 'ready', mode: modeOf(answer) })
      expect(line, `${locale}: unrecorded session shows the no-record word`).toBe(display.translate(locale, 'mode.switch.notOn'))
      expect(line, `${locale}: and never the on-word`).not.toBe(display.translate(locale, 'mode.switch.on'))
    }
  })
})

/* ----------------------------------------------------------------- writes -- */

describe('switch set: writes the same durable record the command writes', () => {
  it('off writes { enabled:false, setBy:"switch:mode" } and carries no workflow shape', async () => {
    const target = session()
    const result = await call(deps([target], true), 'POST', { action: 'set', sessionId: SESSION, enabled: false })
    expect(result.status).toBe(200)
    expect(result.json).toMatchObject({ ok: true, action: 'set' })
    expect(modeOf(result)).toEqual({
      enabled: false,
      source: 'record',
      setBy: 'switch:mode',
      // The route has no acting agent: the record's informational turn is 0.
      turn: 0,
      workflowMode: null,
      fallback: true,
    })
    // The response is the read-back, not the request: the session's own log says it.
    expect(readModeRecord(target)).toMatchObject({ v: 1, enabled: false, setBy: 'switch:mode', turn: 0 })
    expect(readModeRecord(target)?.workflowMode).toBeUndefined()
  })

  it('on selects the full workflow, exactly like an explicit `/workflow`', async () => {
    const target = session()
    const result = await call(deps([target], false), 'POST', { action: 'set', sessionId: SESSION, enabled: true })
    expect(modeOf(result)).toMatchObject({
      enabled: true,
      source: 'record',
      setBy: 'switch:mode',
      turn: 0,
      workflowMode: 'full',
      fallback: false,
    })
    expect(readModeRecord(target)).toMatchObject({ enabled: true, setBy: 'switch:mode', workflowMode: 'full' })
  })

  it('refuses a non-boolean `enabled` without touching the record', async () => {
    const target = session()
    for (const enabled of ['false', 0, null, {}]) {
      const refused = await call(deps([target], true), 'POST', { action: 'set', sessionId: SESSION, enabled })
      expect(refused.status).toBe(400)
      expect(refused.json).toMatchObject({ ok: false, code: 'mode/enabled' })
    }
    expect(readModeRecord(target)).toBeUndefined()
  })

  it('answers mode/write when the session refuses the append, and does not claim the state', async () => {
    // A real Session that accepts the append but never shows the record back —
    // the "a session can accept an append without committing it" case `setMode`
    // exists to catch. Only a real instance can stand in: the brand check inside
    // `appendPluginRecord` rejects a structural double.
    const refusing = session()
    Object.defineProperty(refusing, 'ownEvents', { value: () => [], configurable: true })
    const routeDeps: ModeRouteDeps = {
      sessions: { get: () => refusing },
      fallback: () => true,
    }
    const result = await call(routeDeps, 'POST', { action: 'set', sessionId: SESSION, enabled: false })
    expect(result.status).toBe(503)
    expect(result.json).toMatchObject({ ok: false, code: 'mode/write' })
    expect(String(result.json?.error)).toContain('not readable back')
    // No state is reported on failure, so a button cannot show a toggle nobody wrote.
    expect(result.json?.mode).toBeUndefined()
  })
})

/* --------------------------------------------------------------- refusals -- */

describe('switch route refusals', () => {
  it('reads the switch over GET, so a method-refusing middle box cannot blank the button', async () => {
    const target = session()
    const result = await call(
      deps([target], true),
      'GET',
      undefined,
      `${MODE_ROUTE_PATH}?action=status&sessionId=${SESSION}`,
    )
    expect(result.status).toBe(200)
    expect(result.json).toMatchObject({ ok: true, action: 'status' })
    expect(modeOf(result)).toMatchObject({ enabled: true, source: 'default' })
    // A read never writes: the record is still absent afterwards.
    expect(readModeRecord(target)).toBeUndefined()
  })

  it('refuses a write over GET and any other method, and says which method it refused', async () => {
    const target = session()
    const written = await call(
      deps([target], true),
      'GET',
      undefined,
      `${MODE_ROUTE_PATH}?action=set&sessionId=${SESSION}&enabled=true`,
    )
    expect(written.status).toBe(405)
    expect(written.json).toMatchObject({ ok: false, code: 'mode/method' })
    // RFC 9110: a 405 names the methods the resource does accept. Without it the
    // answer is the same unexplained 405 the operator reported.
    expect(written.response.headers['allow']).toBe('GET, POST')
    expect(readModeRecord(target)).toBeUndefined()

    const warned: string[] = []
    const put = await call(
      deps([target], true, { logger: { warn: (message: string) => { warned.push(message) } } as never }),
      'PUT',
      { action: 'status', sessionId: SESSION },
    )
    expect(put.status).toBe(405)
    expect(put.json).toMatchObject({ ok: false, code: 'mode/method' })
    expect(put.response.headers['allow']).toBe('GET, POST')
    // The refused request itself is recorded: an unexplained 405 was the reported bug.
    expect(warned.some(message => message.includes('PUT'))).toBe(true)
  })

  it('rejects an unknown action and a body that is not a JSON object', async () => {
    const target = session()
    const unknown = await call(deps([target], true), 'POST', { action: 'toggle', sessionId: SESSION })
    expect(unknown.status).toBe(400)
    expect(unknown.json).toMatchObject({ ok: false, code: 'mode/action' })

    const notJson = await call(deps([target], true), 'POST', 'not json')
    expect(notJson.status).toBe(400)
    expect(notJson.json).toMatchObject({ ok: false, code: 'mode/body' })

    const arrayBody = await call(deps([target], true), 'POST', '[1,2]')
    expect(arrayBody.status).toBe(400)
    expect(arrayBody.json).toMatchObject({ ok: false, code: 'mode/body' })

    const empty = await call(deps([target], true), 'POST')
    expect(empty.status).toBe(400)
    expect(empty.json).toMatchObject({ ok: false, code: 'mode/body' })
  })

  it('names a missing sessionId separately from a session that is not live', async () => {
    const target = session()
    const missing = await call(deps([target], true), 'POST', { action: 'status' })
    expect(missing.status).toBe(400)
    expect(missing.json).toMatchObject({ ok: false, code: 'mode/request' })

    // A finished child session and a session reopened from history are both simply not
    // in the live store. That is its own code, because the composer has a sentence for
    // it; the id goes to the log, not into the payload the composer prints.
    const warned: string[] = []
    const unknown = await call(
      deps([target], true, { logger: { warn: (message: string) => { warned.push(message) } } as never }),
      'POST',
      { action: 'status', sessionId: OTHER_SESSION },
    )
    expect(unknown.status).toBe(404)
    expect(unknown.json).toMatchObject({ ok: false, code: 'mode/not-live' })
    const message = String(unknown.json?.error ?? '')
    // The sentence the composer used to paste into Chinese was `no live session <id>`.
    expect(message).not.toContain('no live session')
    expect(message).not.toContain(OTHER_SESSION)
    expect(message).toContain('not live')
    // The id is still recoverable for an operator, from the one place that keeps it.
    expect(warned.some(line => line.includes(OTHER_SESSION))).toBe(true)
  })

  it('says the Host has no session store rather than answering an invented state', async () => {
    const unavailable = await call({ fallback: () => true }, 'POST', { action: 'status', sessionId: SESSION })
    expect(unavailable.status).toBe(503)
    expect(unavailable.json).toMatchObject({ ok: false, code: 'mode/unavailable' })
  })

  it('states an unreadable configuration rather than guessing a default', async () => {
    const target = session()
    const broken = () => { throw new Error('config is invalid') }
    const result = await call({ sessions: storeOf([target]), fallback: broken }, 'POST', {
      action: 'status',
      sessionId: SESSION,
    })
    expect(result.status).toBe(503)
    expect(result.json).toMatchObject({ ok: false, code: 'mode/config' })
  })

  it('still answers a written record when the configuration is unreadable', async () => {
    // The switch must not depend on the config being valid: a broken edit would
    // otherwise make a switch the user just set look unset.
    const target = session()
    const broken = () => { throw new Error('config is invalid') }
    await call(deps([target], true), 'POST', { action: 'set', sessionId: SESSION, enabled: false })
    const read = await call({ sessions: storeOf([target]), fallback: broken }, 'POST', {
      action: 'status',
      sessionId: SESSION,
    })
    expect(read.status).toBe(200)
    expect(modeOf(read)).toMatchObject({ enabled: false, source: 'record', fallback: null })
  })

  it('refuses a request the composition\'s fence rejects, before any read', async () => {
    const target = session()
    const result = await call(
      deps([target], true, { connection: { requestRejection: () => 403 } }),
      'POST',
      { action: 'set', sessionId: SESSION, enabled: false },
    )
    expect(result.status).toBe(403)
    expect(result.body).toBe('')
    expect(readModeRecord(target)).toBeUndefined()
  })
})

/* ----------------------------------------------------------------- wiring -- */

interface FakeRoute {
  kind: string
  path: string
  handler: (req: unknown, res: FakeResponse) => void | Promise<void>
}

function wiring(options: { webServer?: boolean; sessions?: Session[] } = {}) {
  const routes: FakeRoute[] = []
  const effects: (() => unknown)[] = []
  const webServer = {
    register: (route: FakeRoute) => {
      routes.push(route)
      return () => {}
    },
  }
  const sessions = options.sessions ?? []
  const child: ModeHostContext = {
    ...options.webServer === false ? {} : { webServer: webServer as unknown as NonNullable<ModeHostContext['webServer']> },
    connection: { requestRejection: () => undefined },
    sessions: storeOf(sessions),
    effect: ((installer: () => unknown) => {
      const disposer = installer()
      if (typeof disposer === 'function') effects.push(disposer as () => unknown)
      return disposer
    }) as unknown as NonNullable<ModeHostContext['effect']>,
  }
  const ctx: ModeHostContext = {
    sessions: storeOf(sessions),
    inject: (_deps: readonly string[], callback: (child: ModeHostContext) => void) => { callback(child) },
    effect: ((installer: () => unknown) => {
      const disposer = installer()
      if (typeof disposer === 'function') effects.push(disposer as () => unknown)
      return disposer
    }) as unknown as NonNullable<ModeHostContext['effect']>,
  }
  installModeRoute({ ctx, fallback: () => true })
  return { routes, effects }
}

interface CordisDouble {
  /** Injected names: readable as properties, as a real fiber's injections are. */
  injected: Record<string, unknown>
  /** Every service in scope, whether or not this fiber injected it. */
  lookup: Record<string, unknown>
}

/**
 * A Host context whose property reads are guarded the way cordis guards them.
 *
 * A plain object literal cannot stand in for this: cordis wraps every context in a
 * proxy whose `get` trap throws `cannot get property "<name>" without inject` for a
 * service the current fiber did not inject, rather than reading `undefined`. A double
 * made of an object literal therefore silently accepted the direct read that fails in
 * the running Host, which is why `mode-surface`'s unguarded `source[name]` read passed
 * every test and still turned the composer switch into a red error line. This double
 * keeps the guard, an `inject` list that only injects what it is given, and the
 * unguarded `get(name)` lookup that resolves anything in scope.
 */
function cordisContext(double: CordisDouble): ModeHostContext {
  const target = {
    inject: (_deps: readonly string[], callback: (child: ModeHostContext) => void) => { callback(proxy) },
    get: (name: string) => double.lookup[name],
    effect: (installer: () => undefined | (() => unknown)) => installer(),
  }
  const proxy: ModeHostContext = new Proxy(target as unknown as ModeHostContext, {
    get(object, property, receiver) {
      // Symbols (`util.inspect`, `then`) and the context's own members are not
      // services and are never guarded on a real context either.
      if (typeof property !== 'string' || Reflect.has(object, property)) {
        return Reflect.get(object, property, receiver)
      }
      if (Reflect.has(double.injected, property)) return double.injected[property]
      throw new Error(`cannot get property "${property}" without inject`)
    },
    has: (object, property) => Reflect.has(object, property) || Reflect.has(double.injected, property as string),
  })
  return proxy
}

describe('mounting the switch route', () => {
  it('registers one exact route on the switch path, tied to the plugin lifetime', () => {
    const wired = wiring()
    expect(wired.routes).toHaveLength(1)
    expect(wired.routes[0]!.kind).toBe('exact')
    expect(wired.routes[0]!.path).toBe(MODE_ROUTE_PATH)
    expect(MODE_ROUTE_PATH).toBe('/dsh-workflow/mode')
    expect(wired.effects).toHaveLength(1)
  })

  it('registers nothing without a web server, and stays inert without `inject`', () => {
    expect(wiring({ webServer: false }).routes).toHaveLength(0)
    const noInject: ModeHostContext = {}
    expect(() => installModeRoute({ ctx: noInject, fallback: () => true })).not.toThrow()
  })

  it('warns when the composition has no web server, so a silent 405 is diagnosable', () => {
    const warned: string[] = []
    const child: ModeHostContext = {
      connection: { requestRejection: () => undefined },
      effect: (() => {}) as unknown as NonNullable<ModeHostContext['effect']>,
    }
    const ctx: ModeHostContext = {
      inject: (_deps: readonly string[], callback: (child: ModeHostContext) => void) => { callback(child) },
    }
    installModeRoute({ ctx, fallback: () => true, logger: { warn: (message: string) => { warned.push(message) } } as never })
    expect(warned.some(message => message.includes('no webServer'))).toBe(true)
  })

  it('mounts without an injected `sessions` and resolves the store through `get`', async () => {
    const target = session()
    const routes: FakeRoute[] = []
    const webServer = {
      register: (route: FakeRoute) => {
        routes.push(route)
        return () => {}
      },
    }
    // A composition that reaches `sessions` through `get` only — the real one: the
    // route deliberately injects `webServer` and `connection` alone so a store that
    // mounts later still answers, which means every direct `sessions` property read
    // on a real cordis context *throws* instead of reading `undefined`. The old
    // `serviceOf` let that throw escape, so the `?? serviceOf(ctx, …)` fallback never
    // ran and the route answered `500 mode/internal`: the composer's red
    // "模式服务没有回应" line, with the switch unable to open.
    const ctx = cordisContext({
      injected: { webServer, connection: { requestRejection: () => undefined } },
      lookup: { sessions: storeOf([target]) },
    })
    installModeRoute({ ctx, fallback: () => true })
    expect(routes).toHaveLength(1)

    // The reported request: a POST, which the Host used to answer itself with a 405
    // when the route mounted nothing, and which the route then answered with a 500
    // while resolving the store. It must read the store's real session and say 200.
    const posted = fakeResponse()
    await routes[0]!.handler(fakeRequest('POST', { action: 'status', sessionId: SESSION }), posted)
    expect(posted.statusCode).toBe(200)
    expect(posted.body).not.toContain('mode/internal')
    expect(JSON.parse(posted.body)).toMatchObject({
      ok: true,
      action: 'status',
      mode: { enabled: true, source: 'default', fallback: true },
    })

    // A switch that reads but cannot write is the same dead button: the write path
    // resolves the same guarded store, and the record lands on the real session.
    const written = fakeResponse()
    await routes[0]!.handler(fakeRequest('POST', { action: 'set', sessionId: SESSION, enabled: false }), written)
    expect(written.statusCode).toBe(200)
    expect(written.body).not.toContain('mode/internal')
    expect(JSON.parse(written.body)).toMatchObject({ ok: true, action: 'set', mode: { enabled: false, source: 'record' } })
    expect(readModeRecord(target)).toMatchObject({ enabled: false, setBy: 'switch:mode' })

    // And the read-only GET path the button retries through stays answered.
    const read = fakeResponse()
    await routes[0]!.handler(
      fakeRequest('GET', undefined, `${MODE_ROUTE_PATH}?action=status&sessionId=${SESSION}`),
      read,
    )
    expect(read.statusCode).toBe(200)
    expect(JSON.parse(read.body)).toMatchObject({ ok: true, mode: { enabled: false, source: 'record' } })
  })

  it('answers a composition with no store at all as unavailable, never as a missing session', async () => {
    const routes: FakeRoute[] = []
    const child: ModeHostContext = {
      webServer: { register: (route: FakeRoute) => { routes.push(route); return () => {} } } as unknown as NonNullable<ModeHostContext['webServer']>,
      connection: { requestRejection: () => undefined },
      effect: ((installer: () => unknown) => {
        installer()
        return () => {}
      }) as unknown as NonNullable<ModeHostContext['effect']>,
    }
    installModeRoute({
      ctx: { inject: (_deps: readonly string[], callback: (child: ModeHostContext) => void) => { callback(child) } },
      fallback: () => true,
    })
    const answer = fakeResponse()
    await routes[0]!.handler(fakeRequest('POST', { action: 'status', sessionId: SESSION }), answer)
    expect(answer.statusCode).toBe(503)
    expect(JSON.parse(answer.body)).toMatchObject({ ok: false, code: 'mode/unavailable' })
  })

  it('drives the switch through the registered handler', async () => {    const target = session()
    const wired = wiring({ sessions: [target] })
    const route = wired.routes[0]!
    const off = fakeResponse()
    await route.handler(
      fakeRequest('POST', { action: 'set', sessionId: SESSION, enabled: false }),
      off,
    )
    expect(off.statusCode).toBe(200)
    expect(readModeRecord(target)).toMatchObject({ enabled: false, setBy: 'switch:mode' })
  })
})

/* ------------------------------------------------------ intake integration -- */

describe('the block intake reads the switch this route wrote', () => {
  it('refuses a block after the route turns the session off, and accepts it again after on', async () => {
    const target = session()
    // No record: the intake refuses, whatever the deployment default says.
    expect(canAcceptBlock(target), 'no record, no admission').toBe(false)

    await call(deps([target], true), 'POST', { action: 'set', sessionId: SESSION, enabled: true })
    expect(canAcceptBlock(target)).toBe(true)

    await call(deps([target], true), 'POST', { action: 'set', sessionId: SESSION, enabled: false })
    expect(canAcceptBlock(target), 'an explicit off is never an admission').toBe(false)
  })
})

/* ------------------------------------------------------------ persistence -- */

describe('the switch survives a restart, because it is the session log', () => {
  it('reads the same value from a session restored from the written events', async () => {
    const target = session()
    await call(deps([target], true), 'POST', { action: 'set', sessionId: SESSION, enabled: false })
    // A restart is a new Session built from the stored events: no memory of the
    // click exists, and the fallback is `true` (workflowDefault on), so only the
    // durable record can make this read `false`.
    const restored = SessionClass.create(OTHER_SESSION as never, target.ownEvents() as never)
    const read = await call(deps([restored], true), 'POST', { action: 'status', sessionId: OTHER_SESSION })
    expect(read.status).toBe(200)
    expect(modeOf(read)).toMatchObject({ enabled: false, source: 'record', setBy: 'switch:mode', fallback: true })
  })
})

/* ---------------------------------------------------------- same source -- */

describe('the button and `/workflow` write one record, never two', () => {
  it('reads back the state the command wrote, and the command reads back the button', async () => {
    const target = session()
    // `/workflow off` through the real handler (no model message, no run).
    expect(workflowCommand().handler({ agent: { session: target, turn: 3 }, rawInput: 'off' }))
      .toMatchObject({ kind: 'success' })
    const afterCommand = await call(deps([target], true), 'POST', { action: 'status', sessionId: SESSION })
    expect(modeOf(afterCommand)).toMatchObject({ enabled: false, source: 'record', setBy: 'command:/workflow off' })

    // The button's own write, then the command's read path.
    await call(deps([target], true), 'POST', { action: 'set', sessionId: SESSION, enabled: true })
    expect(readModeRecord(target)).toMatchObject({ enabled: true, setBy: 'switch:mode', workflowMode: 'full' })

    // One record, one reader: `/workflow on` is a no-op change of the same value and
    // still rewrites that same record rather than a second copy.
    expect(workflowCommand().handler({ agent: { session: target, turn: 4 }, rawInput: 'on' }))
      .toMatchObject({ kind: 'success' })
    expect(readModeRecord(target)).toMatchObject({ enabled: true, setBy: 'command:/workflow' })
    const final = await call(deps([target], true), 'POST', { action: 'status', sessionId: SESSION })
    expect(modeOf(final)).toMatchObject({ enabled: true, source: 'record', setBy: 'command:/workflow' })
  })
})
