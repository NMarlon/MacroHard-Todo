# Fluent 2 完成音效与移动端分级触觉反馈

## Goal

参照微软 Microsoft To Do（原 Wunderlist 声学基因 + Fluent 2 Sound System）与 Apple HIG / Material 3 触觉分级规范，完善桌面端与移动端的任务/步骤完成音效与触觉反馈体系，让勾选待办拥有清脆、柔和、解压的正向闭合体验。

## Scope & Requirements

### 1. 核心适配器与设置层（`packages/core`）
- 在 `PlatformAdapter`（`packages/core/src/store/adapter.ts`）中扩展统一交互反馈钩子：
  - 保留 `playCompletionSound?(): void`（向后兼容）；
  - 新增 `FeedbackEvent` 联合类型（`task-complete` / `task-uncomplete` / `step-complete` / `step-uncomplete` / `task-star` / `task-unstar` / `task-myday-add` / `task-myday-remove`）与 `onFeedback?(event: FeedbackEvent): void`；
  - 新增 `playStepCompletionSound?(): void`（或复用 `onFeedback` + `settings.playCompletionSound` 开关控制）。
- 在 `Settings`（`packages/core/src/domain/model.ts`）中：
  - 保留现有 `playCompletionSound: boolean`（默认 `true`），控制桌面端与移动端完成提示音（主任务 + 子步骤轻音）；
  - 新增移动端独立开关 `hapticsEnabled?: boolean`（在 `DEFAULT_SETTINGS` 默认 `true`，`normalizeDb` 兼容旧数据缺省为 `true`），将「完成音效」与「触觉震动」解耦，关闭音效时仍可保留触觉反馈，或独立关闭震动。
- 在 `createTodoStore`（`packages/core/src/store/store.ts`）中集中触发反馈：
  - `toggleComplete`：仅「未完成 → 已完成」时触发 `task-complete` 与（若 `playCompletionSound` 开启）`playCompletionSound()`；取消完成触发 `task-uncomplete` 且**绝不播放完成音**；
  - `toggleStep`：仅「未完成 → 已完成」时触发 `step-complete` 与（若 `playCompletionSound` 开启）`playStepCompletionSound()`；取消完成触发 `step-uncomplete`；
  - `toggleImportance`：星标开启触发 `task-star`，取消触发 `task-unstar`；
  - `setMyDay`：加入「我的一天 / 明天」触发 `task-myday-add`，移出触发 `task-myday-remove`。
- 补充中英文 i18n 文案（`settings.haptics` / `settings.previewSound`）。

### 2. 桌面端高保真 Fluent 2 合成音效（`apps/desktop`）
- 升级 `apps/desktop/src/utils/sound.ts`：
  - **主任务完成音 (`playCompletionChime`)**：纯 Web Audio API 物理建模钢片琴 / 清脆风铃音色——极短起音瞬态（~3ms）、柔和钟琴谐波（基频 + 二倍八度 + 轻微非整数金属泛音快速衰减）、双音上行四度/五度明亮共鸣（如 `B5 987.77Hz → E6 1318.51Hz`）+ 自然空气感指数衰减（~420ms），响度克制（峰值防削波），支持多音叠加（快速连点多条任务清脆连响不截断、无爆音）；
  - **子步骤完成音 (`playStepCompletionChime`)**：更短更轻的单点清脆木琴/铃音（~160ms，明显轻于主任务，体现层级感）；
  - 设置页开启「播放完成提示音」开关时自动试听一次 `playCompletionChime()`，让用户即时感受音效。
- `tauriAdapter` 接入 `playCompletionSound` 与 `playStepCompletionSound`。

### 3. 移动端真实完成音效 + 分级触觉震动（`apps/mobile`）
- 生成轻量离线 WAV 音效资产（通过可复现脚本 `scripts/generate-sounds.mjs` 用与桌面端一致的钢片琴声学算法离线合成，避免任何版权风险，总体积 < 35KB）：
  - `apps/mobile/assets/sounds/complete.wav`（主任务清脆“叮～”，~0.48s，22.05kHz 16-bit mono PCM）
  - `apps/mobile/assets/sounds/step-complete.wav`（子步骤轻脆“哒”，~0.20s，22.05kHz 16-bit mono PCM）
- 安装官方 `expo-audio`（与 Expo SDK 58 对齐），创建 `apps/mobile/src/utils/feedback.ts`：
  - **音效播放**：使用 `expo-audio` 预加载播放器池（支持 2 路叠加防连点截断），配置礼貌音频会话（`playsInSilentMode: false`、`interruptionMode: "mixWithOthers"`——**尊重手机静音开关，绝不打断音乐/播客**）；若运行在尚未重编原生模块的旧 Dev Build 上，自动捕获降级并仅记录一次 `warn` 日志，绝不崩溃；
  - **分级触觉震动**（受 `settings.hapticsEnabled ?? true` 控制）：
    - `task-complete`：`Haptics.notificationAsync(Success)`（与完成音 0ms 同步）
    - `step-complete`：`Haptics.selectionAsync()`（轻量层级区分）
    - `task-star` / `task-myday-add`：`Haptics.impactAsync(Light)`
    - `task-uncomplete` / `step-uncomplete` / `task-unstar` / `task-myday-remove`：静默（无正向奖赏震动）
- `mobileAdapter` 完整接入 `playCompletionSound`、`playStepCompletionSound`、`onFeedback`；
- 移动端设置页（`apps/mobile/app/settings/index.tsx`）：
  - 「播放完成提示音」开启时自动试听一次完成音；
  - 新增独立的「触觉震动反馈」开关（`settings.haptics`），开启时给一次 `Light` 轻震反馈。

## Acceptance Criteria

- [x] `packages/core` 扩展 `PlatformAdapter`（`playStepCompletionSound`、`onFeedback`）与 `Settings.hapticsEnabled`（向后兼容旧 DB，不破坏 WebDAV sync 与 `agent-bridge`）。
- [x] 新增核心单测验证 `toggleComplete` / `toggleStep` / `toggleImportance` / `setMyDay` 在完成/取消、开关开/关下的精准回调触发。
- [x] `scripts/generate-sounds.mjs` 可一键复现生成 `apps/mobile/assets/sounds/{complete,step-complete}.wav`，并附带单测校验 WAV 头与音频非静音/防削波。
- [x] 桌面端 `sound.ts` 升级为钢片琴物理建模主任务/子步骤双音色，支持连续勾选叠加，设置开关开启时试听。
- [x] 移动端接入 `expo-audio` + `feedback.ts`（静音尊重 + 混音不打断音乐 + 旧 Dev Build 优雅降级）与分级 `Haptics`，设置页补齐「触觉震动反馈」开关与开启试听/试震。
- [x] `npm run verify -- --coverage` 全量通过，更新 `.trellis/spec/frontend/component-guidelines.md`。
