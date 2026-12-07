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
 * A second cue plays when an agent asks the user a structured question. The
 * question is detected on the session feed as a `tool/call` named
 * `ask_user_question` (the narrower `user-questions/request` waterfall never
 * reaches a plugin context). It has its own on/off switch and its own
 * configurable sound, independent of the completion sound. Runtime counters
 * are exposed through status() so the settings panel can show whether the
 * listener fired and whether a sound was actually played — this makes a
 * silent dialog cue diagnosable without reading the host log.
 *
 * The settings panel in the Web UI talks to {@link apply} over a Host RPC
 * endpoint. In manual-save mode the panel stages changes as a draft and only
 * persists the whole snapshot through DSH's `configEditor` service when the
 * user presses Save, so the choice survives a panel refresh or a full
 * application restart without editing any file by hand.
 *
 * @module dsh-mac-completion-sound
 */

import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'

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
 * Fixed on-disk diagnostics file. The settings panel can only read in-memory
 * counters through an authenticated RPC, which is awkward when the cue fires
 * while no panel is open. Writing one line per event to a stable file makes a
 * silent dialog cue diagnosable after the fact with a single `read`.
 * Kept under the user's home dir, next to DSH's own data.
 */
const DIAG_FILE = `${homedir()}/.dsh/mac-completion-sound-diagnostics.log`

/**
 * Append one timestamped line to the on-disk diagnostics log. All I/O errors
 * are swallowed: diagnostics must never disturb the agent turn. Volume is tiny
 * (a few lines per agent turn), so no rotation is needed for diagnostic use.
 * @param {string} message - what happened.
 */
function logFile(message) {
  try {
    const line = `${new Date().toISOString()} ${message}\n`
    try { appendFileSync(DIAG_FILE, line) } catch (error) {
      // ENOENT (dir missing): create the file once, then a later append will work.
      if (error?.code === 'ENOENT') {
        try { writeFileSync(DIAG_FILE, line) } catch { /* give up quietly */ }
      }
      // EACCES or anything else: diagnostics are best-effort, stay silent.
    }
  } catch { /* logging must never break a turn */ }
}

/**
 * Runtime diagnostics for the dialog cue, exposed through status() so a silent
 * cue can be traced from the settings panel. These are in-memory counters,
 * reset when the plugin (re)activates; they are deliberately not persisted.
 */
const diagnostics = {
  questionEvents: 0,   // times an ask_user_question tool/call was seen
  questionCues: 0,     // times a dialog cue actually reached afplay
  lastQuestionSound: null, // sound name used for the most recent dialog cue
}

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
  // Live settings, seeded from the persisted row. The panel reads these through
  // the RPC endpoint below; the `save` action persists the whole draft at once
  // via configEditor so a refresh or restart reads the same values back.
  const settings = {
    completionSound: normalizeSound(config.completionSound, 'Hero'),
    errorSound: normalizeSound(config.errorSound, 'Basso'),
    // Dialog cue has its own sound; default follows the completion sound when
    // unset so existing installs keep the same audible behaviour.
    questionSound: normalizeSound(config.questionSound, normalizeSound(config.completionSound, 'Hero')),
    playOnError: config.playOnError === true,
    playOnQuestion: config.playOnQuestion !== false, // default on: the user asked for this cue
    volume: clampVolume(config.volume ?? 1),
  }

  /**
   * Persist one setting into this bundle's own config row through DSH's
   * configEditor service. The editor keeps the rest of the profile file,
   * validates the candidate and serializes the write; it never rewrites the
   * profile by hand. Returns `null` on success or an error descriptor on
   * failure, so callers can report a rejection instead of claiming success.
   *
   * @param {string} field - config key to write.
   * @param {unknown} value - the new value.
   * @returns {Promise<{code: string, message: string} | null>}
   */
  async function persist(field, value) {
    try {
      const entry = ctx.fiber?.entry
      const editor = ctx.get('configEditor')
      if (entry === undefined || editor === undefined) {
        return { code: 'not-persistable', message: 'Configuration cannot be saved in this profile.' }
      }
      const current = (config && typeof config === 'object') ? config : {}
      await editor.edit(entry, () => ({ ...current, [field]: value }))
      // Keep our in-memory seed aligned so a later status() in this same fiber
      // reflects what was just written (the plugin may restart and re-apply).
      config[field] = value
      return null
    } catch (error) {
      return { code: 'save-failed', message: String(error?.message ?? error) }
    }
  }

  /**
   * Persist a whole settings snapshot in one configEditor edit. Used by the
   * manual-save panel: nothing is written until the user presses Save, then all
   * fields land together (atomic from the profile file's point of view).
   *
   * @param {object} values - the complete settings object to write.
   * @returns {Promise<{code: string, message: string} | null>}
   */
  async function persistAll(values) {
    try {
      const entry = ctx.fiber?.entry
      const editor = ctx.get('configEditor')
      if (entry === undefined || editor === undefined) {
        return { code: 'not-persistable', message: 'Configuration cannot be saved in this profile.' }
      }
      const current = (config && typeof config === 'object') ? config : {}
      await editor.edit(entry, () => ({ ...current, ...values }))
      Object.assign(config, values)
      return null
    } catch (error) {
      return { code: 'save-failed', message: String(error?.message ?? error) }
    }
  }

  /**
   * Play a named system sound at the current volume, if that sound is present.
   * Resolution happens at play time (not once at activation) so switching to a
   * sound that was missing at startup takes effect immediately.
   * @param {string} name - a sound name from {@link SOUNDS}.
   * @returns {boolean} whether a cue was actually played.
   */
  function cue(name) {
    const file = soundPath(name)
    if (file === null) return false
    playCount += 1
    logDiagnostic(ctx, `cue #${playCount} sound=${name}`)
    logFile(`cue #${playCount} sound=${name} volume=${settings.volume}`)
    play(file, settings.volume)
    return true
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
    logFile(`activate UNAVAILABLE platform=${process.platform} sound=${settings.completionSound}`)
  } else {
    logDiagnostic(ctx, `activate: sound=${settings.completionSound} volume=${settings.volume} owner claimed`)
    logFile(`activate sound=${settings.completionSound} volume=${settings.volume} owner claimed`)
  }

  // One dialog can be logged both as a main `tool/call` and as a PTC
  // `tool/ptc-dispatch`. Remember call ids already handled in this process so
  // a single question never plays twice.
  const handledQuestionCalls = new Set()

  ctx.on('session/event', (session, event) => {
    // --- Dialog cue -------------------------------------------------------
    // An agent asking the user a structured question is recorded on the
    // session firehose as a `tool/call` (or `tool/ptc-dispatch` for a PTC
    // sub-call) whose name is `ask_user_question`. Unlike the narrower
    // `user-questions/request` waterfall — which is dispatched inside the
    // service's own scope and never reaches a plugin context — this feed is
    // delivered to every plugin, so the listener always fires.
    if (event?.type === 'tool/call' || event?.type === 'tool/ptc-dispatch') {
      const d = event.data
      if (d?.name !== 'ask_user_question') return
      // A PTC sub-call that errored never surfaced a real dialog.
      if (event.type === 'tool/ptc-dispatch' && d.isError === true) return
      const callId = d.callId ?? d.subCallId
      if (callId !== undefined) {
        if (handledQuestionCalls.has(callId)) return
        // Bound the set so a long-running host cannot grow it without limit.
        if (handledQuestionCalls.size > 500) handledQuestionCalls.clear()
        handledQuestionCalls.add(callId)
      }
      diagnostics.questionEvents += 1
      logFile(`question ${event.type} #${diagnostics.questionEvents} enabled=${settings.playOnQuestion} sound=${settings.questionSound}`)
      logDiagnostic(ctx, `question ${event.type} #${diagnostics.questionEvents} enabled=${settings.playOnQuestion} sound=${settings.questionSound}`)
      if (settings.playOnQuestion && cue(settings.questionSound)) {
        diagnostics.questionCues += 1
        diagnostics.lastQuestionSound = settings.questionSound
        logFile(`question CUE played #${diagnostics.questionCues} sound=${settings.questionSound}`)
      } else {
        logFile(`question NO CUE (enabled=${settings.playOnQuestion})`)
      }
      return
    }

    if (event?.type !== 'turn/end') return
    logFile(`turn/end reason=${event?.data?.reason?.kind ?? 'completed'}`)

    const reason = event.data?.reason
    const kind = typeof reason?.kind === 'string' ? reason.kind : 'completed'

    if (kind === 'completed') {
      cue(settings.completionSound)
      return
    }
    if (settings.playOnError && ERROR_REASONS.has(kind)) {
      cue(settings.errorSound)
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
    diagnostics: { ...diagnostics },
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
    const invalidSound = () => ({ ok: false, error: { code: 'invalid-sound', message: 'Unknown sound.', details: {} } })
    const failed = (failure) => ({ ok: false, error: { code: failure.code, message: failure.message, details: {} } })
    const actions = {
      status: () => ok(),
      sound: async (payload) => {
        const next = payload?.completionSound
        if (typeof next !== 'string' || !SOUNDS.includes(next)) return invalidSound()
        const previous = settings.completionSound
        settings.completionSound = next
        const failure = await persist('completionSound', next)
        if (failure) { settings.completionSound = previous; return failed(failure) }
        return ok()
      },
      errorSound: async (payload) => {
        const next = payload?.errorSound
        if (typeof next !== 'string' || !SOUNDS.includes(next)) return invalidSound()
        const previous = settings.errorSound
        settings.errorSound = next
        const failure = await persist('errorSound', next)
        if (failure) { settings.errorSound = previous; return failed(failure) }
        return ok()
      },
      questionSound: async (payload) => {
        const next = payload?.questionSound
        if (typeof next !== 'string' || !SOUNDS.includes(next)) return invalidSound()
        const previous = settings.questionSound
        settings.questionSound = next
        const failure = await persist('questionSound', next)
        if (failure) { settings.questionSound = previous; return failed(failure) }
        return ok()
      },
      playOnError: async (payload) => {
        const next = payload?.value === true
        const previous = settings.playOnError
        settings.playOnError = next
        const failure = await persist('playOnError', next)
        if (failure) { settings.playOnError = previous; return failed(failure) }
        return ok()
      },
      playOnQuestion: async (payload) => {
        const next = payload?.value === true
        const previous = settings.playOnQuestion
        settings.playOnQuestion = next
        const failure = await persist('playOnQuestion', next)
        if (failure) { settings.playOnQuestion = previous; return failed(failure) }
        return ok()
      },
      volume: async (payload) => {
        const next = clampVolume(payload?.volume)
        const previous = settings.volume
        settings.volume = next
        const failure = await persist('volume', next)
        if (failure) { settings.volume = previous; return failed(failure) }
        return ok()
      },
      /** Validate and persist the entire draft in one shot (manual save mode). */
      save: async (payload) => {
        const draft = payload?.settings
        if (!draft || typeof draft !== 'object') return failed({ code: 'bad-request', message: 'Invalid settings.' })
        const next = {
          completionSound: normalizeSound(draft.completionSound, settings.completionSound),
          errorSound: normalizeSound(draft.errorSound, settings.errorSound),
          questionSound: normalizeSound(draft.questionSound, settings.questionSound),
          playOnError: draft.playOnError === true,
          playOnQuestion: draft.playOnQuestion !== false,
          volume: clampVolume(draft.volume ?? settings.volume),
        }
        const failure = await persistAll(next)
        if (failure) return failed(failure)
        Object.assign(settings, next)
        return ok()
      },
      /** Play a sound once so the user can hear the choice before saving it. */
      preview: (payload) => {
        const name = typeof payload?.sound === 'string' ? payload.sound : settings.completionSound
        if (soundPath(name) === null) {
          return { ok: false, error: { code: 'unavailable-sound', message: 'That sound is not installed.', details: {} } }
        }
        cue(name)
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
  errorSound: [...SOUNDS],
  questionSound: [...SOUNDS],
  playOnError: false,
  playOnQuestion: true,
  volume: 1,
}
