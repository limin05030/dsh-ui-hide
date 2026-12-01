/**
 * dsh-ui-hide — Host half.
 *
 * Owns the durable state of the "hide every DSH element, show only the wallpaper"
 * mode and serves it to the browser half over same-origin HTTP routes under
 * `/dsh-ui-hide`.
 *
 * Why a Host half at all (and not localStorage):
 *   DSH Desktop runs the Web application on an OS-assigned loopback port
 *   (`--port 0`), so every launch can use a different origin and browser
 *   storage is not a dependable place for "stay hidden after a restart" or for
 *   the unhide password. One small JSON file under the DSH home survives
 *   restarts, new ports, and a cleared browser profile.
 *
 * State file: `${DSH_HOME:-~/.dsh}/dsh-ui-hide/state.json`
 *   {
 *     "version": 1,
 *     "persist": false,     // restore the hidden state on the next launch
 *     "hidden":  false,     // last known hidden state
 *     "password": null | { "salt": "<hex>", "hash": "<hex scrypt>" }
 *   }
 *
 * Routes (all under the `/dsh-ui-hide` prefix):
 *   GET  /dsh-ui-hide/state            -> { persist, hidden, hasPassword }
 *   PUT  /dsh-ui-hide/state            <- { persist?, hidden? } -> same view
 *   POST /dsh-ui-hide/password         <- { password: string | null } -> { hasPassword }
 *   POST /dsh-ui-hide/password/verify  <- { password } -> { ok, retryAfterMs? }
 *
 * The password is stored only as a salted scrypt digest; the browser never
 * receives the digest, only `hasPassword`. Verification happens here so the
 * gate cannot be bypassed by editing browser-side code.
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

export const inject = ['webServer']

/** Route family prefix (no trailing slash; matches the prefix exactly and below). */
const BASE = '/dsh-ui-hide'
const MAX_BODY_BYTES = 8 * 1024
const PASSWORD_MAX_CHARS = 200
const MAX_FAILURES = 5
const FAILURE_WINDOW_MS = 30_000

function dshHome() {
  const fromEnv = process.env.DSH_HOME
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') return fromEnv
  return path.join(os.homedir(), '.dsh')
}

function statePath() {
  return path.join(dshHome(), 'dsh-ui-hide', 'state.json')
}

function defaultState() {
  return {
    version: 1,
    persist: false,
    hidden: false,
    clickReveal: false,
    anyKeyReveal: false,
    idleHide: false,
    idleMinutes: 5,
    idleCountsAgent: true,
    password: null,
  }
}

/** Read the durable state; a missing, unreadable, or malformed file means defaults. */
function readState() {
  try {
    const raw = fs.readFileSync(statePath(), 'utf8')
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return defaultState()
    return {
      version: 1,
      persist: parsed.persist === true,
      hidden: parsed.hidden === true,
      clickReveal: parsed.clickReveal === true,
      anyKeyReveal: parsed.anyKeyReveal === true,
      idleHide: parsed.idleHide === true,
      idleMinutes:
        typeof parsed.idleMinutes === 'number' && Number.isFinite(parsed.idleMinutes)
          ? Math.min(60, Math.max(1, Math.round(parsed.idleMinutes)))
          : 5,
      idleCountsAgent: parsed.idleCountsAgent !== false,
      password:
        parsed.password && typeof parsed.password.salt === 'string' && typeof parsed.password.hash === 'string'
          ? { salt: parsed.password.salt, hash: parsed.password.hash }
          : null,
    }
  } catch {
    return defaultState()
  }
}

/** Atomic write: temp file in the same directory, then rename; owner-only mode. */
function writeState(next) {
  const file = statePath()
  const dir = path.dirname(file)
  fs.mkdirSync(dir, { recursive: true })
  const tmp = path.join(dir, `.state.${process.pid}.${Date.now()}.tmp`)
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2), { encoding: 'utf8', mode: 0o600 })
  fs.renameSync(tmp, file)
}

/** Public view: never exposes the password digest. */
function publicView(state) {
  return {
    persist: state.persist,
    hidden: state.hidden,
    clickReveal: state.clickReveal,
    anyKeyReveal: state.anyKeyReveal,
    idleHide: state.idleHide,
    idleMinutes: state.idleMinutes,
    idleCountsAgent: state.idleCountsAgent,
    hasPassword: state.password !== null,
  }
}

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return { salt, hash }
}

function passwordMatches(stored, password) {
  if (!stored) return true
  try {
    const got = scryptSync(String(password ?? ''), stored.salt, 64)
    const want = Buffer.from(stored.hash, 'hex')
    return got.length === want.length && timingSafeEqual(got, want)
  } catch {
    return false
  }
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let settled = false
    const fail = (error) => {
      if (settled) return
      settled = true
      req.destroy()
      reject(error)
    }
    const timer = setTimeout(() => fail(new Error('timeout')), 15_000)
    req.on('data', (chunk) => {
      if (settled) return
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        clearTimeout(timer)
        fail(new Error('too large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('error', (error) => {
      clearTimeout(timer)
      fail(error)
    })
    req.on('end', () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      const text = Buffer.concat(chunks).toString('utf8').trim()
      if (text === '') return resolve({})
      try {
        const parsed = JSON.parse(text)
        resolve(parsed && typeof parsed === 'object' ? parsed : {})
      } catch {
        reject(new Error('invalid json'))
      }
    })
  })
}

/** Serialize read-modify-write cycles so concurrent requests cannot drop updates. */
function createStore() {
  let queue = Promise.resolve()
  return {
    read: readState,
    update(mutate) {
      const run = queue.then(() => {
        const next = mutate(readState()) || readState()
        writeState(next)
        return next
      })
      queue = run.then(
        () => undefined,
        () => undefined,
      )
      return run
    },
  }
}

function createHandler() {
  const store = createStore()
  const guard = { failures: 0, until: 0 }

  return async function handler(req, res) {
    let pathname
    try {
      pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname
    } catch {
      sendJson(res, 400, { error: 'bad request' })
      return
    }
    if (pathname.length > 1 && pathname.endsWith('/')) pathname = pathname.slice(0, -1)
    const sub = pathname.slice(BASE.length)
    const method = (req.method || 'GET').toUpperCase()

    try {
      if (sub === '/state' && (method === 'GET' || method === 'HEAD')) {
        sendJson(res, 200, publicView(store.read()))
        return
      }

      if (sub === '/state' && method === 'PUT') {
        const body = await readJsonBody(req)
        const next = await store.update((state) => {
          const merged = { ...state }
          if (typeof body.persist === 'boolean') merged.persist = body.persist
          if (typeof body.hidden === 'boolean') merged.hidden = body.hidden
          if (typeof body.clickReveal === 'boolean') merged.clickReveal = body.clickReveal
          if (typeof body.anyKeyReveal === 'boolean') merged.anyKeyReveal = body.anyKeyReveal
          if (typeof body.idleHide === 'boolean') merged.idleHide = body.idleHide
          if (typeof body.idleCountsAgent === 'boolean') merged.idleCountsAgent = body.idleCountsAgent
          if (typeof body.idleMinutes === 'number' && Number.isFinite(body.idleMinutes)) {
            merged.idleMinutes = Math.min(60, Math.max(1, Math.round(body.idleMinutes)))
          }
          return merged
        })
        sendJson(res, 200, publicView(next))
        return
      }

      if (sub === '/password' && method === 'POST') {
        const body = await readJsonBody(req)
        const raw = body.password
        if (raw !== null && typeof raw !== 'string') {
          sendJson(res, 400, { error: 'password must be a string or null' })
          return
        }
        if (typeof raw === 'string' && raw.length > PASSWORD_MAX_CHARS) {
          sendJson(res, 400, { error: 'password too long' })
          return
        }
        const next = await store.update((state) => ({
          ...state,
          password: raw ? hashPassword(raw) : null,
        }))
        guard.failures = 0
        guard.until = 0
        sendJson(res, 200, { hasPassword: next.password !== null })
        return
      }

      if (sub === '/password/verify' && method === 'POST') {
        const now = Date.now()
        if (guard.until > now) {
          sendJson(res, 429, { ok: false, retryAfterMs: guard.until - now })
          return
        }
        const body = await readJsonBody(req)
        const state = store.read()
        const ok = passwordMatches(state.password, body.password)
        if (ok) {
          guard.failures = 0
          guard.until = 0
          sendJson(res, 200, { ok: true })
          return
        }
        guard.failures += 1
        if (guard.failures >= MAX_FAILURES) {
          guard.failures = 0
          guard.until = now + FAILURE_WINDOW_MS
          sendJson(res, 429, { ok: false, retryAfterMs: FAILURE_WINDOW_MS })
          return
        }
        sendJson(res, 200, { ok: false, remaining: MAX_FAILURES - guard.failures })
        return
      }

      sendJson(res, 404, { error: 'not found' })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const status = message === 'too large' ? 413 : message === 'timeout' ? 408 : 400
      try {
        sendJson(res, status, { error: message })
      } catch {
        /* response already gone */
      }
    }
  }
}

export function apply(ctx) {
  const handler = createHandler()
  ctx.effect(() =>
    ctx.webServer.register({
      kind: 'prefix',
      path: BASE,
      handler: (req, res) => {
        void handler(req, res)
      },
    }),
  )
}
