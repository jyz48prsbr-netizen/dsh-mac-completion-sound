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
        desc: 'Agent 一轮任务结束或弹出选择对话框时，用 macOS 系统自带音效播放一声提示。改好设置后点「保存」即写入，刷新或重启后仍生效。音频由系统提供，不占体积、不联网。',
        soundLabel: '完成音效',
        subCompletion: '任务完成时播放，选一个你喜欢的音效',
        preview: '试听',
        errorLabel: '出错时也提示',
        errorSoundLabel: '出错音效',
        subError: '出错、被阻塞或达到输出上限时，用另一种音效提醒',
        questionLabel: '弹窗选择时也提示',
        subQuestion: 'Agent 弹出选择对话框时播放，可选独立音效',
        questionSoundLabel: '弹窗音效',
        diagTitle: '弹窗诊断',
        subDiag: '用于排查弹窗提示音不响：事件次数是弹窗被监听到的次数，播放次数是真正发声的次数',
        diagEvents: '监听到弹窗',
        diagCues: '实际播放',
        diagLastSound: '上次音效',
        diagNone: '尚未触发',
        volumeLabel: '音量',
        subVolume: '统一控制所有提示音的音量大小',
        statusTitle: '当前状态',
        subStatus: '以下是已保存的设置',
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
        save: '保存设置',
        revert: '放弃更改',
        unsaved: '有未保存的更改：点「保存设置」后生效，刷新或重启会丢失未保存的更改。',
        savedOk: '已保存',
        note: '弹窗音效可独立选择，默认与完成音效一致。音效来自 /System/Library/Sounds/。',
        errPrefix: '操作失败：',
      },
      en: {
        nav: 'Completion sound',
        title: 'Completion sound',
        desc: 'Plays a macOS built-in sound when an agent turn finishes or a choice dialog opens. Set it up, press Save, and it survives a refresh or restart. The audio comes from the system, so it adds no package weight and makes no network request.',
        soundLabel: 'Completion sound',
        subCompletion: 'Played when a task finishes — pick the sound you like',
        preview: 'Preview',
        errorLabel: 'Also cue on failure',
        errorSoundLabel: 'Failure sound',
        subError: 'Play a different sound on failure, block, or output limit',
        questionLabel: 'Cue when a choice dialog opens',
        subQuestion: 'Played when a choice dialog opens — pick its own sound',
        questionSoundLabel: 'Dialog sound',
        diagTitle: 'Dialog diagnostics',
        subDiag: 'For troubleshooting a silent dialog cue: events = times a dialog was observed, plays = times a sound actually played',
        diagEvents: 'Dialogs observed',
        diagCues: 'Sounds played',
        diagLastSound: 'Last sound',
        diagNone: 'Not triggered yet',
        volumeLabel: 'Volume',
        subVolume: 'Master volume for all cues',
        statusTitle: 'Current settings',
        subStatus: 'These are the saved settings',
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
        save: 'Save settings',
        revert: 'Discard changes',
        unsaved: 'Unsaved changes: press Save settings to apply. Refreshing or restarting will discard them.',
        savedOk: 'Saved',
        note: 'The dialog sound is independently selectable and defaults to the completion sound. Sounds come from /System/Library/Sounds/.',
        errPrefix: 'Failed: ',
      },
    }

    // Lightweight inline SVG icon set (Lucide-style stroke paths).
    const ICONS = {
      check: ['M20 6 9 17l-5-5'],
      bell: ['M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9', 'M13.73 21a2 2 0 0 1-3.46 0'],
      volume: ['M11 5 6 9H2v6h4l5 4V5z', 'M19.07 4.93a10 10 0 0 1 0 14.14', 'M15.54 8.46a5 5 0 0 1 0 7.07'],
      alert: ['M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z', 'M12 9v4', 'M12 17h.01'],
      message: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
      play: ['M5 3l14 9-14 9V3z'],
      info: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 16v-4', 'M12 8h.01'],
      save: ['M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z', 'M17 21v-8H7v8', 'M7 3v5h8'],
      undo: ['M3 7v6h6', 'M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13'],
    }

    function Icon({ name, size, color }) {
      const paths = ICONS[name] || ICONS.info
      return h('svg', {
        width: size || 18, height: size || 18, viewBox: '0 0 24 24', fill: 'none',
        stroke: color || 'currentColor', strokeWidth: 2, strokeLinecap: 'round',
        strokeLinejoin: 'round', style: { flexShrink: 0, display: 'block' },
      }, paths.map(function (d, i) { return h('path', { key: i, d: d }) }))
    }

    function Card({ icon, title, subtitle, children, accentBg, accentColor }) {
      return h('div', {
        style: {
          border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.28))', borderRadius: 12,
          padding: '14px 16px', marginBottom: 12,
          background: 'var(--dsw-alias-bg-layer-1, transparent)',
        },
      },
        h('div', { style: { display: 'flex', alignItems: 'flex-start', gap: 11, marginBottom: 12 } },
          h('div', {
            style: {
              width: 32, height: 32, borderRadius: 9, flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: accentBg || 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.08))',
              color: accentColor || 'var(--dsw-alias-brand-primary, #3370ff)',
            },
          }, h(Icon, { name: icon, size: 18 })),
          h('div', { style: { flex: 1, minWidth: 0, paddingTop: 1 } },
            h('div', { style: { fontSize: 14, fontWeight: 600, lineHeight: 1.35 } }, title),
            subtitle
              ? h('div', { style: { fontSize: 12, opacity: 0.6, marginTop: 3, lineHeight: 1.45 } }, subtitle)
              : null
          )
        ),
        children
      )
    }

    function Switch({ on, onClick, label }) {
      return h('div', {
        role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-label': label,
        onClick: onClick,
        style: {
          display: 'inline-flex', alignItems: 'center', width: 40, height: 22,
          borderRadius: 11, padding: 2, boxSizing: 'border-box', flexShrink: 0,
          cursor: 'pointer',
          background: on ? 'var(--dsw-alias-brand-primary, #3370ff)' : 'var(--dsw-alias-border-l3, #c9cdd4)',
          transition: 'background .18s',
        },
      },
        h('span', {
          style: {
            width: 18, height: 18, borderRadius: '50%', background: '#fff',
            transform: on ? 'translateX(18px)' : 'translateX(0)',
            transition: 'transform .18s', boxShadow: '0 1px 3px rgba(0,0,0,.22)',
          },
        })
      )
    }

    // Only these six fields are editable / persisted; other status fields
    // (sounds, missing, supported, diagnostics) are read-only from the host.
    function pick(v) {
      return {
        completionSound: v?.completionSound || 'Hero',
        errorSound: v?.errorSound || 'Basso',
        // Fall back to the completion sound for installs that predate this field.
        questionSound: v?.questionSound || v?.completionSound || 'Hero',
        playOnError: v?.playOnError === true,
        playOnQuestion: v?.playOnQuestion !== false,
        volume: typeof v?.volume === 'number' ? v.volume : 1,
      }
    }

    function Panel({ t, rpc, initial }) {
      const [status, setStatus] = useState(initial || null)
      const [draft, setDraft] = useState(pick(initial))
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')
      const [savedFlash, setSavedFlash] = useState(false)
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
      useEffect(function () {
        (async function () {
          const v = await call('status')
          if (v && alive.current) setDraft(pick(v))
        })()
      }, [call])

      const sounds = status?.sounds || []
      const missing = status?.missing || []
      const current = draft.completionSound
      const currentError = draft.errorSound
      const currentQuestion = draft.questionSound
      const volume = draft.volume
      const playOnError = draft.playOnError
      const playOnQuestion = draft.playOnQuestion

      const dirty = JSON.stringify(pick(draft)) !== JSON.stringify(pick(status))

      const update = function (patch) { setDraft(function (d) { return { ...d, ...patch } }) }
      const save = async function () {
        const v = await call('save', { settings: pick(draft) })
        if (v && alive.current) {
          setDraft(pick(v))
          setSavedFlash(true)
          setTimeout(function () { if (alive.current) setSavedFlash(false) }, 1800)
        }
      }
      const revert = function () { setDraft(pick(status)); setError('') }

      const brand = 'var(--dsw-alias-brand-primary, #3370ff)'
      const line = '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.28))'

      const selectStyle = {
        flex: 1, minWidth: 0, padding: '7px 10px', borderRadius: 8, fontSize: 13,
        border: line, background: 'var(--dsw-alias-fill-2, transparent)', color: 'inherit',
        outline: 'none', cursor: busy ? 'default' : 'pointer',
      }
      const btnStyle = {
        display: 'inline-flex', alignItems: 'center', gap: 5,
        padding: '7px 12px', borderRadius: 8, fontSize: 13, fontWeight: 500,
        cursor: busy ? 'default' : 'pointer',
        border: '1px solid ' + brand, background: 'transparent', color: brand,
        opacity: busy ? 0.6 : 1, whiteSpace: 'nowrap', transition: 'background .15s',
      }
      const toggleRow = {
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
      }

      function soundPicker(value, onChange, onPreview, markMissing) {
        return h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
          h('select', {
            value: value, disabled: busy, onChange: onChange, style: selectStyle,
          }, sounds.map(function (name) {
            return h('option', { key: name, value: name },
              name + (markMissing && missing.indexOf(name) >= 0 ? t('missingMark') : ''))
          })),
          h('button', {
            type: 'button', disabled: busy, style: btnStyle, onClick: onPreview,
          }, h(Icon, { name: 'play', size: 13, color: brand }), t('preview'))
        )
      }

      return h('div', { style: { padding: '6px 2px', color: 'var(--dsw-alias-label-primary)' } },
        // Header
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 11, marginBottom: 10 } },
          h('div', {
            style: {
              width: 38, height: 38, borderRadius: 11, flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.08))',
              border: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.18))',
              color: brand, boxShadow: 'none',
            },
          }, h(Icon, { name: 'bell', size: 21 })),
          h('div', { style: { minWidth: 0 } },
            h('h3', { style: { margin: 0, fontSize: 17, fontWeight: 650, lineHeight: 1.3 } }, t('title')),
            h('div', { style: { fontSize: 12, opacity: 0.6, marginTop: 2 } }, t('nav'))
          )
        ),
        h('p', { style: { margin: '0 0 16px', opacity: 0.75, fontSize: 13, lineHeight: 1.6 } }, t('desc')),

        // Completion sound
        h(Card, { icon: 'check', title: t('soundLabel'), subtitle: t('subCompletion') },
          soundPicker(
            current,
            function (ev) { update({ completionSound: ev.target.value }) },
            function () { call('preview', { sound: current }) },
            true
          )
        ),

        // Volume
        h(Card, { icon: 'volume', title: t('volumeLabel'), subtitle: t('subVolume') },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 12 } },
            h('input', {
              type: 'range', min: 0, max: 1, step: 0.05, value: volume, disabled: busy,
              onChange: function (ev) { update({ volume: Number(ev.target.value) }) },
              style: { flex: 1, accentColor: brand, cursor: busy ? 'default' : 'pointer' },
            }),
            h('span', {
              style: {
                minWidth: 52, textAlign: 'center', fontSize: 13, fontWeight: 600,
                color: brand, padding: '4px 8px', borderRadius: 7,
                background: 'rgba(51,112,255,.1)', fontVariantNumeric: 'tabular-nums',
              },
            }, Math.round(volume * 100) + '%')
          )
        ),

        // Error cue
        h(Card, {
          icon: 'alert', title: t('errorLabel'), subtitle: t('subError'),
      accentBg: 'var(--dsw-alias-bg-layer-2, rgba(245,63,63,.12))', accentColor: 'var(--dsw-alias-state-error-primary, #f53f3f)',
        },
          h('div', toggleRow,
            h('span', { style: { fontSize: 13, opacity: 0.85 } },
              playOnError ? t('on') : t('off')),
            h(Switch, {
              on: playOnError, label: t('errorLabel'),
              onClick: function () { update({ playOnError: !playOnError }) },
            })
          ),
          playOnError ? h('div', { style: { marginTop: 12, opacity: 1 } },
            soundPicker(
              currentError,
              function (ev) { update({ errorSound: ev.target.value }) },
              function () { call('preview', { sound: currentError }) },
              false
            )
          ) : null
        ),

        // Question-dialog cue
        h(Card, { icon: 'message', title: t('questionLabel'), subtitle: t('subQuestion') },
          h('div', toggleRow,
            h('span', { style: { fontSize: 13, opacity: 0.85 } },
              playOnQuestion ? t('on') : t('off')),
            h(Switch, {
              on: playOnQuestion, label: t('questionLabel'),
              onClick: function () { update({ playOnQuestion: !playOnQuestion }) },
            })
          ),
          playOnQuestion ? h('div', { style: { marginTop: 12, opacity: 1 } },
            h('div', { style: { fontSize: 12, opacity: 0.6, marginBottom: 6 } }, t('questionSoundLabel')),
            soundPicker(
              currentQuestion,
              function (ev) { update({ questionSound: ev.target.value }) },
              function () { call('preview', { sound: currentQuestion }) },
              false
            )
          ) : null
        ),

        // Unsaved-changes banner
        dirty ? h('div', {
          style: {
            display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, lineHeight: 1.5,
            color: 'var(--dsw-alias-state-warn-primary, #d46b08)',
            background: 'var(--dsw-alias-bg-layer-2, rgba(250,140,22,.1))',
            border: '1px solid var(--dsw-alias-border-l2, rgba(250,140,22,.35))', borderRadius: 9,
            padding: '9px 12px', marginBottom: 12,
          },
        }, h(Icon, { name: 'info', size: 15 }), t('unsaved')) : null,

        // Save / discard actions
        h('div', { style: { display: 'flex', gap: 10, marginBottom: 14 } },
          h('button', {
            type: 'button', disabled: busy || !dirty,
            style: {
              display: 'inline-flex', alignItems: 'center', gap: 7, flex: 1,
              justifyContent: 'center', padding: '10px 14px', borderRadius: 9,
              fontSize: 14, fontWeight: 600,
              cursor: busy || !dirty ? 'default' : 'pointer',
              border: 'none',
              background: savedFlash ? 'var(--dsw-alias-state-success-primary, #00b42a)' : brand, color: '#fff',
              opacity: busy || (!dirty && !savedFlash) ? 0.5 : 1,
              transition: 'background .18s, opacity .18s',
            },
            onClick: save,
          },
            h(Icon, { name: savedFlash ? 'check' : 'save', size: 16, color: '#fff' }),
            savedFlash ? t('savedOk') : t('save')
          ),
          h('button', {
            type: 'button', disabled: busy || !dirty,
            style: {
              display: 'inline-flex', alignItems: 'center', gap: 7,
              padding: '10px 14px', borderRadius: 9, fontSize: 14, fontWeight: 500,
              cursor: busy || !dirty ? 'default' : 'pointer',
              border: line, background: 'transparent', color: 'inherit',
              opacity: busy || !dirty ? 0.5 : 1,
            },
            onClick: revert,
          }, h(Icon, { name: 'undo', size: 15 }), t('revert'))
        ),

        // Status summary (saved values)
        h(Card, { icon: 'info', title: t('statusTitle'), subtitle: t('subStatus') },
          h('div', {
            style: {
              display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 14px',
              borderTop: line, paddingTop: 12,
            },
          }, [
            [t('statusSound'), status?.completionSound],
            [t('statusError'), (status?.playOnError === true ? t('on') : t('off')) + ' · ' + status?.errorSound],
            [t('statusQuestion'), status?.playOnQuestion !== false ? t('on') + ' · ' + (status?.questionSound || status?.completionSound) : t('off')],
            [t('statusVolume'), Math.round((typeof status?.volume === 'number' ? status.volume : 1) * 100) + '%'],
            [t('statusPlatform'), status?.supported ? t('supported') : t('unsupported')],
          ].map(function (pair) {
            return h('div', { key: pair[0], style: { minWidth: 0 } },
              h('div', { style: { fontSize: 12, opacity: 0.6, marginBottom: 3 } }, pair[0]),
              h('div', {
                style: {
                  fontSize: 13, fontWeight: 600, color: brand,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                },
              }, pair[1]))
          }))
        ),

        // Dialog diagnostics — read-only counters from the host, refreshed on
        // each status round-trip. Helps tell "listener never fired" from
        // "fired but no sound played".
        h(Card, { icon: 'info', title: t('diagTitle'), subtitle: t('subDiag') },
          h('div', {
            style: {
              display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px 14px',
              borderTop: line, paddingTop: 12,
            },
          }, [
            [t('diagEvents'), status?.diagnostics?.questionEvents ?? 0],
            [t('diagCues'), status?.diagnostics?.questionCues ?? 0],
            [t('diagLastSound'), status?.diagnostics?.lastQuestionSound || t('diagNone')],
          ].map(function (pair) {
            return h('div', { key: pair[0], style: { minWidth: 0 } },
              h('div', { style: { fontSize: 12, opacity: 0.6, marginBottom: 3 } }, pair[0]),
              h('div', {
                style: { fontSize: 13, fontWeight: 600, color: brand, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
              }, pair[1]))
          }))
        ),

        busy ? h('div', { style: { opacity: 0.6, fontSize: 12, margin: '2px 4px 8px' } }, t('saving')) : null,
        error ? h('div', {
          style: {
            color: 'var(--dsw-alias-state-error-primary, #f53f3f)', fontSize: 12, margin: '2px 4px 8px',
            padding: '8px 10px', borderRadius: 8, background: 'var(--dsw-alias-bg-layer-2, rgba(245,63,63,.08))',
          },
        }, error) : null,
        h('div', { style: { opacity: 0.5, fontSize: 12, lineHeight: 1.5, margin: '4px 4px 0' } }, t('note'))
      )
    }

    /** Placeholder shown until the first RPC round-trip returns real settings. */
    function initialStatus() {
      return {
        completionSound: 'Hero', errorSound: 'Basso', questionSound: 'Hero', playOnError: false, playOnQuestion: true, volume: 1,
        sounds: ['Hero', 'Glass', 'Tink', 'Purr', 'Basso', 'Ping', 'Pop', 'Funk'],
        missing: [], supported: true,
        diagnostics: { questionEvents: 0, questionCues: 0, lastQuestionSound: null },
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
