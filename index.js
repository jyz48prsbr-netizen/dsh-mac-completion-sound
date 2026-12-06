/**
 * macOS completion sound for DeepSeek Harness.
 *
 * Listens to the session event firehose and plays one of the sounds that ship
 * with macOS (`/System/Library/Sounds/*.aiff`) through `afplay` when an agent
 * turn ends. The sounds are read from the OS, so this package ships no audio
 * files and makes no network request.
 *
 * Why the session feed rather than a client hook: a turn can finish while the
 * window is in the background or unfocused, which is exactly the moment the
 * cue matters. Playing on the host means it does not depend on the Web page
 * being alive or on the browser tab being audible.
 *
 * The settings panel in the Web UI talks to {@link apply} over a Host RPC
 * endpoint, so a user can pick a sound and preview it without editing any
 * configuration file.
 *
 * @module dsh-mac-completion-sound
 */

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'

/** The macOS system sounds this plugin offers, in display order. */
const SOUNDS = ['Hero', 'Glass', 'Tink', 'Purr', 'Basso', 'Ping', 'Pop', 'Funk']

/** Directory macOS keeps its built-in alert sounds in. */
const SOUND_DIR = '/System/Library/Sounds'

/** The suffix macOS uses for those built-in sounds. */
const SOUND_EXT = '.aiff'

/** How long `afplay` may run before it is killed; the longest system sound is ~2.2s. */
const PLAY_TIMEOUT_MS = 8_000

/** Host service this plugin needs for its settings panel. */
export const inject = ['connection']

/** The Host RPC endpoint the Client settings section posts to. */
const RPC_ENDPOINT = 'dsh-mac-completion-sound-mac-completion-sound'

/**
 * Process-wide key claiming the single active cue owner.
 *
 * A symbol, so it cannot collide with an unrelated plugin writing a same-named
 * string property onto the global object.
 */
const SOUND_OWNER = Symbol.for('dsh-mac-completion-sound.owner')

/** Count of cues played in this process, for the diagnostics log. */
let playCount = 0

/**
 * Write one line to the host log when a logger is available.
 * @param {object} ctx - the plugin context.
 * @param {string} message - what happened.
 */
function logDiagnostic(ctx, message) {
  try { ctx.logger?.info?.(`dsh-mac-completion-sound: ${message}`) } catch { /* logging must never break a turn */ }
}

/**
 * Turn-end reasons that mean "the work stopped and a human may need to look".
 * `completed` is the ordinary success case; the rest are the failure modes the
 * turn can end with. `aborted` is excluded on purpose: the user cancelled, so
 * they are already looking at the session.
 */
const ERROR_REASONS = new Set(['error', 'blocked', 'max-tokens'])

/**
 * Resolve a configured sound name to an existing system sound file.
 * @param {string} name - a sound name such as `Hero`, without extension.
 * @returns {string | null} the absolute path, or null when the file is absent.
 */
function soundPath(name) {
  if (typeof name !== 'string' || name === '') return null
  // Only a plain name is accepted: a path separator would let the config reach
  // outside the system sound directory.
  if (/[/\\]/.test(name) || name.includes('..')) return null
  const file = `${SOUND_DIR}/${name}${SOUND_EXT}`
  return existsSync(file) ? file : null
}

/**
 * Play one system sound at the given volume, without blocking the caller.
 *
 * Failures are swallowed on purpose: an audio cue must never disturb the agent
 * loop, and a missing `afplay` on a non-macOS host is an expected condition
 * rather than an error worth surfacing on every turn.
 *
 * @param {string} file - absolute path to a sound file.
 * @param {number} volume - 0..1 multiplier.
 */
function play(file, volume) {
  try {
    const child = spawn('afplay', ['-v', String(volume), file], {
      stdio: 'ignore',
      detached: true,
    })
    // Detach so a long sound never holds the host process open, and reap the
    // handle so a failed spawn cannot raise an unhandled error event.
    child.on('error', () => {})
    child.unref()
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL') } catch { /* already exited */ }
    }, PLAY_TIMEOUT_MS)
    // Never keep the process alive just to run this timer.
    if (typeof timer.unref === 'function') timer.unref()
  } catch {
    /* a cue that cannot play is not an error the turn should hear about */
  }
}

/**
 * Clamp a configured volume into the range `afplay` accepts.
 * @param {unknown} value - the raw configuration value.
 * @returns {number} a number in [0, 1]; defaults to 1.
 */
function clampVolume(value) {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return 1
  return Math.min(1, Math.max(0, n))
}

/**
 * Coerce a sound name onto the offered list.
 * @param {unknown} value - the raw configuration value.
 * @param {string} fallback - the name used when `value` is not offered.
 * @returns {string} a name that is always one of {@link SOUNDS}.
 */
function normalizeSound(value, fallback) {
  return typeof value === 'string' && SOUNDS.includes(value) ? value : fallback
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx - the composing fiber's context.
 * @param {object} [config] - this bundle's row configuration.
 */
export function apply(ctx, config = {}) {
  // Live settings. The panel writes these through the RPC endpoint below, so a
  // change applies to the next turn without a restart.
  const settings = {
    completionSound: normalizeSound(config.completionSound, 'Hero'),
    errorSound: normalizeSound(config.errorSound, 'Basso'),
    playOnError: config.playOnError === true,
    volume: clampVolume(config.volume ?? 1),
  }

  // Two fibers composed on one host must never both play a cue for one turn.
  // A reload-or-reload pair would otherwise double every sound, which is heard
  // as two chimes and cannot be traced back from the outside. The claim is per
  // process, released when the owning fiber is disposed, so a later activation
  // (after the first is torn down) still plays.
  if (globalThis[SOUND_OWNER] !== undefined) {
    logDiagnostic(ctx, 'skip: another instance already owns the cue')
    return
  }
  globalThis[SOUND_OWNER] = true
  const releaseOwner = () => {
    if (globalThis[SOUND_OWNER] === true) globalThis[SOUND_OWNER] = undefined
  }
  ctx.effect(() => releaseOwner)

  // Say once, at activation, when the platform cannot serve this plugin. The
  // turn handler then stays silent instead of warning on every turn.
  const supported = process.platform === 'darwin'
  const available = supported && soundPath(settings.completionSound) !== null
  if (!available) {
    ctx.logger?.warn?.(
      'dsh-mac-completion-sound: macOS system sounds are unavailable, no cue will play '
      + `(platform=${process.platform})`,
    )
  } else {
    logDiagnostic(ctx, `activate: sound=${settings.completionSound} volume=${settings.volume} owner claimed`)
  }

  ctx.on('session/event', (session, event) => {
    if (event?.type !== 'turn/end') return
    if (!available) return

    const reason = event.data?.reason
    const kind = typeof reason?.kind === 'string' ? reason.kind : 'completed'

    if (kind === 'completed') {
      const file = soundPath(settings.completionSound)
      if (file !== null) {
        playCount += 1
        logDiagnostic(ctx, `cue #${playCount} turn=${event.data?.turn} reason=${kind}`)
        play(file, settings.volume)
      }
      return
    }
    if (settings.playOnError && ERROR_REASONS.has(kind)) {
      const file = soundPath(settings.errorSound)
      if (file !== null) {
        playCount += 1
        logDiagnostic(ctx, `cue #${playCount} turn=${event.data?.turn} reason=${kind}`)
        play(file, settings.volume)
      }
    }
  })

  /**
   * The settings snapshot the panel renders, plus what the OS actually offers.
   * `missing` lists offered names whose file is absent on this macOS version, so
   * the panel can disable them instead of letting a choice go silent.
   */
  const status = () => ({
    ...settings,
    sounds: [...SOUNDS],
    missing: SOUNDS.filter((name) => soundPath(name) === null),
    supported,
  })

  // --- Host RPC endpoint for the settings panel ---------------------------
  // The Client settings section calls these over DSH's shared /api carrier.
  // Only the fixed methods below are dispatched; the handler never evaluates
  // client-supplied code, and DSH applies browser auth plus Host/Origin trust
  // before this handler runs.
  ctx.inject(['connection'], (scoped) => {
    const connection = scoped.get('connection')
    if (typeof connection?.fetch?.register !== 'function') {
      ctx.logger?.warn?.('[dsh-mac-completion-sound] connection.fetch unavailable; settings panel disabled')
      return
    }
    const ok = () => ({ ok: true, value: status() })
    const actions = {
      status: () => ok(),
      sound: (payload) => {
        const next = payload?.completionSound
        if (typeof next !== 'string' || !SOUNDS.includes(next)) {
          return { ok: false, error: { code: 'invalid-sound', message: 'Unknown sound.', details: {} } }
        }
        settings.completionSound = next
        return ok()
      },
      errorSound: (payload) => {
        const next = payload?.errorSound
        if (typeof next !== 'string' || !SOUNDS.includes(next)) {
          return { ok: false, error: { code: 'invalid-sound', message: 'Unknown sound.', details: {} } }
        }
        settings.errorSound = next
        return ok()
      },
      playOnError: (payload) => {
        settings.playOnError = payload?.value === true
        return ok()
      },
      volume: (payload) => {
        settings.volume = clampVolume(payload?.volume)
        return ok()
      },
      /** Play a sound once so the user can hear the choice before saving it. */
      preview: (payload) => {
        const name = typeof payload?.sound === 'string' ? payload.sound : settings.completionSound
        const file = soundPath(name)
        if (file === null) {
          return { ok: false, error: { code: 'unavailable-sound', message: 'That sound is not installed.', details: {} } }
        }
        play(file, settings.volume)
        return ok()
      },
    }

    let disposer
    try {
      disposer = connection.fetch.register({
        path: `/api/${RPC_ENDPOINT}`,
        methods: ['POST'],
        requestBody: 'buffered',
        async fetch(request) {
          if (request.method !== 'POST') return new Response('method not allowed', { status: 405 })
          if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
            return new Response('content type must be application/json', { status: 415 })
          }
          let message
          try { message = await request.json() } catch { return new Response('body is not JSON', { status: 400 }) }
          const rpcId = typeof message?.rpcId === 'string' ? message.rpcId : 'invalid-request'
          const call = message?.payload
          const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
          const reply = (result) => Response.json({ type: 'server-response', rpcId, result })
          if (message?.type !== 'client-request' || typeof message.rpcId !== 'string'
            || message.method !== RPC_ENDPOINT || !isObj(call) || typeof call.method !== 'string'
            || !Object.hasOwn(call, 'payload')) {
            return reply({ ok: false, error: { code: 'bad-request', message: 'Invalid request.', details: {} } })
          }
          const run = actions[call.method]
          if (run === undefined) {
            return reply({ ok: false, error: { code: 'unknown-method', message: 'Unknown method.', details: {} } })
          }
          try {
            return reply(await run(call.payload))
          } catch (error) {
            return reply({ ok: false, error: { code: 'handler-error', message: String(error?.message ?? error), details: {} } })
          }
        },
      })
      ctx.effect(() => () => {
        try { disposer?.() } catch { /* already released */ }
      }, 'dsh-mac-completion-sound: settings rpc')
    } catch (error) {
      ctx.logger?.warn?.(`[dsh-mac-completion-sound] could not register the settings RPC: ${String(error?.message ?? error)}`)
    }
  })
}

/** Names offered in configuration, for documentation and schema reuse. */
export const configSchema = {
  completionSound: [...SOUNDS],
}
