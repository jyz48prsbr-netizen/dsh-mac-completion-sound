# macOS 完成提示音 / macOS completion sound

Agent 一轮任务跑完、或弹出选择对话框让你做选择时，用 macOS 系统自带的音效播放一声提示。

音频直接读取 `/System/Library/Sounds/` 下的系统文件，由 `afplay` 播放。**插件包内不含任何音频文件**，也不发起网络请求。

## 功能

- 监听会话的 `turn/end` 事件，在回合真正结束时播放提示音。
- 监听会话事件流里的 `tool/call`（`ask_user_question`），在 Agent 弹出结构化选择对话框时播放提示音；跟随已保存的完成音效，带独立开关（默认开启），被动观察不影响原流程。
- 默认音效 **Hero**，可在配置里换成 Glass、Tink、Purr、Basso、Ping、Pop、Funk。
- 可选：出错、被阻塞、达到输出上限时播放另一种提示音（默认关闭）。
- 可调音量。
- 在「设置 → 完成提示音」面板里修改后，点「保存设置」才**写入配置**；保存后刷新面板或重启应用仍保持你的选择。未点保存的更改在刷新或重启后会丢失，面板会给出未保存提示，也可「放弃更改」。
- 试听会即时播放当前草稿中的音效，方便在保存前确认听感。
- 播放走宿主进程而非网页，因此窗口在后台或未聚焦时同样会响。

## 配置

在插件设置或 profile 的 `cordis.patch.yml` 中调整：

| 字段 | 默认值 | 说明 |
|---|---|---|
| `completionSound` | `Hero` | 成功完成时播放的系统音效名 |
| `errorSound` | `Basso` | 出错时播放的音效名 |
| `playOnError` | `false` | 是否在出错时播放提示音 |
| `playOnQuestion` | `true` | 弹出选择对话框时是否播放提示音（跟随完成音效） |
| `volume` | `1` | 音量，0 到 1 |

面板里的修改在点击「保存设置」后，会通过 DSH 的 `configEditor` 一次性写回本插件配置行并持久化，无需手动改文件；落盘失败时面板会提示错误并保留原值。未保存的草稿改动在刷新或重启后丢失。

可选音效名：`Hero`、`Glass`、`Tink`、`Purr`、`Basso`、`Ping`、`Pop`、`Funk`。

```yaml
- id: dsh-mac-completion-sound
  name: dsh-mac-completion-sound
  config:
    completionSound: Tink
    playOnError: true
    volume: 0.8
```

## 安装

通过 DSH 插件市场安装，或直接指定来源：

```
# npm（registry.npmjs.org/dsh-mac-completion-sound）
dsh plugin --profile <profile> add dsh-mac-completion-sound

# GitHub 源码（跟随 main 分支）
dsh plugin --profile <profile> add github:jyz48prsbr-netizen/dsh-mac-completion-sound
```

## 限制

- **仅在 macOS 上工作**：音效来自 macOS 系统目录，`afplay` 也是 macOS 自带。其他平台上插件可以正常加载，但不会发声，并在激活时记录一条警告。
- 被用户主动取消（`aborted`）的回合不播放提示音，因为此时用户正在看会话。
- 音效是系统文件，macOS 大版本之间可能增删个别音效；配置里写了不存在的名字时不会发声，也不会报错。

## 更新记录

### v1.0.9

- 修复弹窗提示音不响：`user-questions/request` 是宿主服务私有作用域里的事件，插件收不到。现改为在会话事件流里识别 `tool/call`（`ask_user_question`），弹窗能稳定触发提示音。
- 新增磁盘诊断日志 `~/.dsh/mac-completion-sound-diagnostics.log`，逐行记录弹窗事件与播放动作，便于事后排查。

### v1.0.8

- 弹窗提示音新增独立音效下拉框与试听，可与完成音效不同（默认沿用完成音效）。
- 设置面板新增「弹窗诊断」卡：显示监听到弹窗的次数、实际播放次数、上次音效，方便排查弹窗提示音不响（计数为内存态，插件重载后归零）。

### v1.0.7

- 修复弹窗提示音不响：`user-questions/request` 带作用域过滤，此前按 agent 注册的监听被 cordis 拦截；现改为在插件全局上下文以 `{ global: true }` 注册一次，所有弹窗都能触发提示音，且不影响真实回答流程。

### v1.0.6

- 设置面板改为卡片化设计，分组更清晰、状态高亮。
- 改为手动保存：改动先暂存为草稿，点「保存设置」才一次性落盘；新增「放弃更改」与未保存提示，试听仍即时播放草稿音效。

### v1.0.5

- 修复设置不持久化：所有面板修改通过 `configEditor` 落盘，刷新/重启后保持用户选择。
- 新增弹窗选择提示音（`user-questions/request`，跟随完成音效，带独立开关，默认开启）。
- 改为播放时解析音效文件，启动时不存在的音效切换后立即生效。

### v1.0.4

- 同步发布到 npm，补齐 `repository`/`homepage`/`bugs` 与 `publishConfig` 元数据。

### v1.0.3

- 补上 `main` 字段，与其它 DSH 插件的包结构保持一致。

### v1.0.2

- 新增 Web 设置面板（设置 → 完成提示音）：下拉选择音效、一键试听、音量滑块、出错提示开关与出错音效选择。改动即时生效，无需改配置文件。
- Host 端新增 RPC 端点，音效名做白名单校验，无法用路径穿越读取系统目录以外的文件。

### v1.0.1

- 修复同一宿主进程中插件被重复激活时提示音播放两次的问题：现在由进程内的单一所有者声明保证一次回合只响一声。
- 新增诊断日志（激活与每次播放），便于排查「没响」或「响多次」。

### v1.0.0

首个版本。

## 许可

MIT。系统音效的版权归 Apple，本插件只引用系统中的文件，不复制、不分发。
