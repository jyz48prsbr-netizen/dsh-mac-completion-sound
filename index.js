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
 * @param {import('@deepseek-ai/cordis').Context} ctx - the composing fiber's context.
 * @param {object} [config] - this bundle's row configuration.
 */
export function apply(ctx, config = {}) {
  const completionSound = config.completionSound ?? 'Hero'
  const errorSound = config.errorSound ?? 'Basso'
  const playOnError = config.playOnError === true
  const volume = clampVolume(config.volume)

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
  logDiagnostic(ctx, `activate: sound=${completionSound} volume=${volume} owner claimed`)

  const completionFile = soundPath(completionSound)
  const errorFile = soundPath(errorSound)

  // Say once, at activation, when the platform cannot serve this plugin. The
  // turn handler then stays silent instead of warning on every turn.
  const available = process.platform === 'darwin' && completionFile !== null
  if (!available && typeof ctx.logger?.warn === 'function') {
    ctx.logger.warn(
      'dsh-mac-completion-sound: macOS system sounds are unavailable, no cue will play '
      + `(platform=${process.platform}, sound=${completionSound})`,
    )
  }

  ctx.on('session/event', (session, event) => {
    if (event?.type !== 'turn/end') return
    if (!available) return

    const reason = event.data?.reason
    const kind = typeof reason?.kind === 'string' ? reason.kind : 'completed'

    if (kind === 'completed') {
      if (completionFile !== null) {
        playCount += 1
        logDiagnostic(ctx, `cue #${playCount} turn=${event.data?.turn} reason=${kind}`)
        play(completionFile, volume)
      }
      return
    }
    if (playOnError && ERROR_REASONS.has(kind) && errorFile !== null) {
      play(errorFile, volume)
    }
  })
}

/** Names offered in configuration, for documentation and schema reuse. */
export const configSchema = {
  completionSound: [...SOUNDS],
}
