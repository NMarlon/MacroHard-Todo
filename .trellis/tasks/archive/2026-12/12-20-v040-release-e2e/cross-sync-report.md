# v0.4.0 三端本地隔离 HTTPS WebDAV 联调报告

2026-12-21，在完全隔离的测试环境下完成桌面端、Android 候选包与 AI 桥接候选包三端实时 HTTPS WebDAV 联调，覆盖 P0-03、P0-04、P0-06（协议边界）及 P0-07。全程未触碰本机 `%APPDATA%`、Windows 凭据管理器、个人 WebDAV 账号或 MuMu 实例 0。

## 联调环境与被测对象

- **WebDAV 服务端**：本地独立 HTTPS WebDAV 服务（`https://127.0.0.1:18443/`，支持 Basic Auth 多账号目录隔离、PROPFIND 207、MKCOL、强/无引号/弱 ETag、`If-None-Match` 304、`If-Match` 412、HTTP 429 `Retry-After` 注入及二进制附件读写）。
- **Android 端**：零修改候选包 `MacroHard-Todo_0.4.0_android-x86_64.apk`（SHA256 `33a83d4b...`），运行于 MuMu Android 15 独立实例 1，经 `adb reverse tcp:18443` 连接本地 HTTPS，使用临时内存 tmpfs CA 信任测试证书（测毕已卸载并关闭实例、恢复 `root_permission=false`）。
- **桌面端**：当前 v0.4.0 `apps/desktop/dist` 前端构建，运行于隔离 Headless Chrome + 独立沙盒数据/凭据/附件目录，真实执行 React UI、Zustand Store、`createSyncScheduler` 及 HTTPS WebDAV 请求。
- **AI 桥接端**：离线安装的候选包 `macrohard-todo-mcp-0.4.0.tgz`（SHA256 `f62a0740...`），验证 `--version` 返回 `0.4.0`。

## 实测结果

### 1. P0-03 三端轮流写入、15 秒条件轮询与 304 零回写（通过）

| 场景 | 实测结果 | 证据摘要 |
| --- | --- | --- |
| 首次连接与建目录 | 通过 | Android 测试连接返回 `PROPFIND 207`；首次同步按 `GET 404 → MKCOL /MacroHardTodo/ & /attachments → PUT 201` 落盘，桌面端拉取到 Android 已有任务 `Fresh-040` |
| AI CLI → 桌面 & Android | 通过 | `todo batch` 新增 `AI-Cross-7083`，桌面端 14,957 ms 可见，Android 4,353 ms 落盘 |
| 稳态条件轮询 | 通过 | 18 秒静默观测期间，桌面端与 Android 均发出带 `If-None-Match` 的 `GET` 并收到 `304 Not Modified`，`PUT = 0`（零回写） |
| 桌面 UI → AI & Android | 通过 | 桌面端 QuickAdd 新增 `PC-Cross-7083`，1,528 ms 自动防抖 `PUT 204`；AI CLI 立即读到，Android 14,263 ms 同步落盘 |
| Android UI → AI & 桌面 | 通过 | MuMu「我的一天」新增 `Mobile-Cross-7083`，4,562 ms 自动 `PUT 204`；AI CLI 立即读到，桌面端 10,494 ms UI 可见 |
| 空闲与后台降频 | 顺带验证 | Android 超 2 分钟无操作自动降频至 30s 轮询（触控即恢复 15s）；桌面端窗口失焦自动进入 60s 后台模式 |

### 2. P0-04 并发写入冲突与 412 重试收敛（通过）

- 服务端注入 `HTTP 412` 时：
  - AI CLI 编辑 `AI-Cross-7083 → AI-Cross-7083-Edited` 经单次重试合并成功；
  - 桌面端新增 `PC-Conflict-7083` 触发精确序列 `PUT 412 → GET 重拉合并 → PUT 204`；
  - 最终桌面端、Android 与远端任务集合完全收敛一致，零丢失、零覆盖。

### 3. P0-06 ETag 与限流协议边界（通过）

- **无引号 ETag（非坚果云域名）**：`todo batch` 按安全策略拒绝写入并提示改用单任务命令；`todo add` 单任务写入及桌面端、Android 端 `If-None-Match → 304` 均原样透传无引号 ETag 并成功。
- **弱 ETag（`W/"..."`）**：`todo batch` 拒写（退出码 3），远端 `data.json` SHA256 保持不变。
- **HTTP 429 + `Retry-After: 2`**：`todo batch` 遵守退避（总耗时 2,210 ms），按 `GET 429 → GET 200 → PUT 204` 自动恢复成功。

### 4. P0-07 头像与附件同步、缺失重试及切换账号隔离（通过）

- 样本：PNG 头像（10,685 B，SHA256 `57c3bb8fec84...`）、含中文载荷的二进制附件 `qa-attachment-v040.txt`（73 B，SHA256 `dc3e6eeb197e...`）。
- **上传与下载核验**：桌面 UI 更换头像（1,215 ms）及任务详情添加附件（405 ms）均自动上传至 `qa_user_a`，远端 SHA256 与源文件逐字节一致；MuMu Android 5,512 ms 自动下载头像落盘，设备端 `sha256sum` 与源文件逐字节一致。
- **缺失头像自动重试恢复**：删除远端头像及 Android 本地缓存后冷启 App，2,016 ms 记录 HTTP 404 且 App 正常无崩溃；恢复远端头像并在同步更新 `lastSyncAt` 后，Android 14,175 ms 自动重试下载并恢复落盘，SHA256 一致。
- **切换账号与缓存作用域隔离（`qa_user_a → qa_user_b`）**：桌面端切换 WebDAV 账号并同步后，`mht-uploaded-attachments` 按 `<base>|<user>|<relPath>` 作用域缓存（共 4 条作用域记录），自动将头像和附件补传至 `qa_user_b`，两侧文件 SHA256 一致；在 `qa_user_b` 写入的专属任务在 `qa_user_a` 端不可见，无串号。
- 桌面端全程控制台错误数为 `0`。

## 发现与说明

1. **Android 15 明文 HTTP 限制（已知行为记录）**：候选 APK 未开启 `usesCleartextTraffic`，在 Android 15 上连接 `http://` WebDAV 地址（例如局域网未配 TLS 的群晖 NAS）会被系统拦截并提示 `CLEARTEXT communication ... not permitted by network security policy`。若仅支持 HTTPS WebDAV 可保持现状并在文档中明确说明；若需支持局域网明文 HTTP NAS，需后续评估是否放宽或提示用户启用 HTTPS。
2. **剩余边界**：本报告使用本地隔离 HTTPS WebDAV 服务完成三端真实联调，尚未覆盖公网自建服务器、坚果云真实线上配额、物理断网重连及 30 分钟连续真机实测（P0-08）。联调结束后已关闭临时服务与 MuMu 实例 1，并清空 `.test-artifacts/v040/cross-sync/`。
