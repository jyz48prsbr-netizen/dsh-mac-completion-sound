window.__ModuleLoader__.load({
  id: 'dsh-mac-completion-sound',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useCallback, useRef } = React

    const NS = 'dsh-mac-completion-sound'
    const RPC_ENDPOINT = 'dsh-mac-completion-sound-mac-completion-sound'

    const DICT = {
      zh: {
        nav: '完成提示音',
        title: '完成提示音',
        desc: 'Agent 一轮任务结束或弹出选择对话框时，用 macOS 系统自带音效播放一声提示。设置会自动保存，刷新或重启后仍生效。音频由系统提供，不占体积、不联网。',
        soundLabel: '完成音效',
        preview: '试听',
        errorLabel: '出错时也提示',
        errorSoundLabel: '出错音效',
        questionLabel: '弹窗选择时也提示',
        volumeLabel: '音量',
        statusTitle: '当前状态',
        statusSound: '完成音效',
        statusError: '出错提示',
        statusQuestion: '弹窗提示',
        statusVolume: '音量',
        statusPlatform: '平台',
        on: '开启',
        off: '关闭',
        supported: '支持',
        unsupported: '不支持（仅 macOS）',
        missingMark: '（此系统上不存在）',
        saving: '处理中…',
        note: '设置会自动保存，刷新界面或重启后仍生效，影响下一轮任务。弹窗提示跟随完成音效。音效来自 /System/Library/Sounds/。',
        errPrefix: '操作失败：',
      },
      en: {
        nav: 'Completion sound',
        title: 'Completion sound',
        desc: 'Plays a macOS built-in sound when an agent turn finishes or a choice dialog opens. Settings are saved automatically and survive a refresh or restart. The audio comes from the system, so it adds no package weight and makes no network request.',
        soundLabel: 'Completion sound',
        preview: 'Preview',
        errorLabel: 'Also cue on failure',
        errorSoundLabel: 'Failure sound',
        questionLabel: 'Cue when a choice dialog opens',
        volumeLabel: 'Volume',
        statusTitle: 'Current settings',
        statusSound: 'Completion sound',
        statusError: 'Failure cue',
        statusQuestion: 'Dialog cue',
        statusVolume: 'Volume',
        statusPlatform: 'Platform',
        on: 'On',
        off: 'Off',
        supported: 'Supported',
        unsupported: 'Unsupported (macOS only)',
        missingMark: ' (not present on this system)',
        saving: 'Working…',
        note: 'Changes are saved automatically and survive a panel refresh or restart. The dialog cue follows the completion sound. Sounds come from /System/Library/Sounds/.',
        errPrefix: 'Failed: ',
      },
    }

    function Switch({ on, onClick, label }) {
      return h('div', {
        role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-label': label,
        onClick: onClick,
        style: {
          display: 'inline-flex', alignItems: 'center', width: 36, height: 20,
          borderRadius: 10, padding: 2, boxSizing: 'border-box', flexShrink: 0,
          cursor: 'pointer',
          background: on ? 'var(--dsw-alias-brand-primary, #3370ff)' : 'var(--dsw-alias-border-l3, #888)',
          transition: 'background .15s',
        },
      },
        h('span', {
          style: {
            width: 16, height: 16, borderRadius: '50%', background: '#fff',
            transform: on ? 'translateX(16px)' : 'translateX(0)',
            transition: 'transform .15s', boxShadow: '0 1px 2px rgba(0,0,0,.25)',
          },
        })
      )
    }

    function Panel({ t, rpc, initial }) {
      const [status, setStatus] = useState(initial || null)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')
      const alive = useRef(true)
      useEffect(function () { alive.current = true; return function () { alive.current = false } }, [])

      const call = useCallback(async function (method, payload) {
        setBusy(true); setError('')
        try {
          const result = await rpc(method, payload || {})
          if (!result || result.ok !== true) {
            setError(t('errPrefix') + (result?.error?.message || 'unknown'))
            return null
          }
          const value = result.value
          if (value && alive.current) setStatus(value)
          return value
        } catch (e) {
          if (alive.current) setError(t('errPrefix') + String(e?.message ?? e))
          return null
        } finally {
          if (alive.current) setBusy(false)
        }
      }, [rpc, t])

      // Pull the real settings once on mount; the injected value is a placeholder.
      useEffect(function () { call('status') }, [call])

      const sounds = status?.sounds || []
      const missing = status?.missing || []
      const current = status?.completionSound || 'Hero'
      const currentError = status?.errorSound || 'Basso'
      const volume = typeof status?.volume === 'number' ? status.volume : 1

      const rowStyle = {
        display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px',
        border: '1px solid var(--dsw-alias-border-l2, #ddd)', borderRadius: 8,
        background: 'transparent', fontSize: 14,
      }
      const btnStyle = {
        padding: '6px 12px', borderRadius: 6, cursor: busy ? 'default' : 'pointer', fontSize: 13,
        border: '1px solid var(--dsw-alias-border-l2, #ddd)',
        background: 'transparent', color: 'inherit', opacity: busy ? 0.6 : 1,
      }
      const selectStyle = {
        padding: '4px 6px', borderRadius: 6, fontSize: 13,
        border: '1px solid var(--dsw-alias-border-l2, #ddd)',
        background: 'transparent', color: 'inherit',
      }

      return h('div', { style: { padding: '8px 4px', color: 'var(--dsw-alias-label-primary)' } },
        h('h3', { style: { margin: '0 0 4px', fontSize: 16 } }, t('title')),
        h('p', { style: { margin: '0 0 16px', opacity: 0.75, fontSize: 13, lineHeight: 1.5 } }, t('desc')),

        // Completion sound picker
        h('div', Object.assign({}, rowStyle, { marginBottom: 10 }),
          h('span', { style: { flex: 1 } }, t('soundLabel')),
          h('select', {
            value: current,
            disabled: busy,
            onChange: function (ev) { call('sound', { completionSound: ev.target.value }) },
            style: selectStyle,
          }, sounds.map(function (name) {
            return h('option', { key: name, value: name },
              name + (missing.indexOf(name) >= 0 ? t('missingMark') : ''))
          })),
          h('button', {
            type: 'button', disabled: busy, style: btnStyle,
            onClick: function () { call('preview', { sound: current }) },
          }, t('preview'))
        ),

        // Volume
        h('div', Object.assign({}, rowStyle, { marginBottom: 10 }),
          h('span', { style: { flex: 1 } }, t('volumeLabel')),
          h('input', {
            type: 'range', min: 0, max: 1, step: 0.05, value: volume, disabled: busy,
            onChange: function (ev) { call('volume', { volume: Number(ev.target.value) }) },
            style: { width: 140 },
          }),
          h('span', { style: { width: 38, textAlign: 'right', opacity: 0.75, fontSize: 13 } },
            Math.round(volume * 100) + '%')
        ),

        // Failure cue toggle
        h('div', Object.assign({}, rowStyle, { marginBottom: 10 }),
          h('span', { style: { flex: 1 } }, t('errorLabel')),
          h(Switch, {
            on: status?.playOnError === true, label: t('errorLabel'),
            onClick: function () { call('playOnError', { value: !(status?.playOnError === true) }) },
          })
        ),

        // Failure sound, only meaningful when the toggle is on
        h('div', Object.assign({}, rowStyle, { marginBottom: 16, opacity: status?.playOnError ? 1 : 0.5 }),
          h('span', { style: { flex: 1 } }, t('errorSoundLabel')),
          h('select', {
            value: currentError,
            disabled: busy || status?.playOnError !== true,
            onChange: function (ev) { call('errorSound', { errorSound: ev.target.value }) },
            style: selectStyle,
          }, sounds.map(function (name) {
            return h('option', { key: name, value: name }, name)
          })),
          h('button', {
            type: 'button', disabled: busy || status?.playOnError !== true, style: btnStyle,
            onClick: function () { call('preview', { sound: currentError }) },
          }, t('preview'))
        ),

        // Question dialog cue toggle (follows the completion sound)
        h('div', Object.assign({}, rowStyle, { marginBottom: 16 }),
          h('span', { style: { flex: 1 } }, t('questionLabel')),
          h(Switch, {
            on: status?.playOnQuestion !== false, label: t('questionLabel'),
            onClick: function () { call('playOnQuestion', { value: !(status?.playOnQuestion !== false) }) },
          })
        ),

        // Status summary
        h('div', { style: { border: '1px solid var(--dsw-alias-border-l2, #ddd)', borderRadius: 8, padding: '10px 12px', marginBottom: 12 } },
          h('div', { style: { fontSize: 13, opacity: 0.8, marginBottom: 8 } }, t('statusTitle')),
          [
            [t('statusSound'), current],
            [t('statusError'), (status?.playOnError === true ? t('on') : t('off')) + ' · ' + currentError],
            [t('statusQuestion'), status?.playOnQuestion !== false ? t('on') + ' · ' + current : t('off')],
            [t('statusVolume'), Math.round(volume * 100) + '%'],
            [t('statusPlatform'), status?.supported ? t('supported') : t('unsupported')],
          ].map(function (pair) {
            return h('div', { key: pair[0], style: { display: 'flex', justifyContent: 'space-between', padding: '3px 0', fontSize: 13 } },
              h('span', { style: { opacity: 0.8 } }, pair[0]),
              h('span', {}, pair[1]))
          })
        ),

        busy ? h('div', { style: { opacity: 0.6, fontSize: 12, marginBottom: 6 } }, t('saving')) : null,
        error ? h('div', { style: { color: '#f53f3f', fontSize: 12, marginBottom: 6 } }, error) : null,
        h('div', { style: { opacity: 0.55, fontSize: 12 } }, t('note'))
      )
    }

    /** Placeholder shown until the first RPC round-trip returns real settings. */
    function initialStatus() {
      return {
        completionSound: 'Hero', errorSound: 'Basso', playOnError: false, playOnQuestion: true, volume: 1,
        sounds: ['Hero', 'Glass', 'Tink', 'Purr', 'Basso', 'Ping', 'Pop', 'Funk'],
        missing: [], supported: true,
      }
    }

    return {
      inject: ['slots', 'locale', 'connection'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICT), 'dsh-mac-completion-sound: dictionaries')

        const rpc = async function (method, payload) {
          return await ctx.connection.rpc.call('/api', RPC_ENDPOINT, { method, payload: payload || {} })
        }

        let stopSettings = null
        stopSettings = ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'dsh-mac-completion-sound',
          order: 89,
          label: function () { return ctx.locale.bind(NS)('nav') },
          locale: NS,
          inject: function () {
            return { t: ctx.locale.bind(NS), rpc: rpc, initial: initialStatus() }
          },
        }, Panel))

        ctx.effect(() => function () {
          if (typeof stopSettings === 'function') stopSettings()
        }, 'dsh-mac-completion-sound: settings section')
      },
    }
  },
})
