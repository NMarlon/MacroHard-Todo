# P0-05 桥接候选包验收

2026-12-20 在 Windows、Node v22.23.2、npm 10.9.8 上通过。构建来源为基线 `1ecffb0` 加本次工作区的版本升级和桥接版本修复。生成的本地候选包未经发布或签名。

- 文件 `.test-artifacts/release/0.4.0/macrohard-todo-mcp-0.4.0.tgz`
- SHA256 `f62a07406fc376a9d3d0a06efce8cc670ef5aa976300529a2b045cc96826d0c7`
- 合并逻辑修复后重建，`packages/core/src/sync/merge.ts` 的 Git blob 为 `2f1ca84a8e7d183341b56ab29a7b961c61d5e5c7`。重新离线安装并复跑下表全部用例，结果通过。
- 复跑命令 `npm run agent:build` 和 `node scripts/release-bridge-e2e.mjs`。脚本将重新打包，使用系统临时目录离线安装并在结束时移除测试副本。
- `npm run agent:typecheck` 通过，`npm run agent:test` 的 10 个套件共 216 项通过。

初测发现 MCP 初始化握手硬编码 0.1.0，CLI 无法查询版本。改为从包清单读取后，离线安装的 CLI、MCP 的 `--version` 和 MCP stdio 初始化握手均返回 0.4.0。已加入 CLI 和 MCP HTTP 回归测试。

| 用例 | CLI | MCP stdio |
| --- | --- | --- |
| 50 条新增 | 1 GET + 1 PUT | 1 GET + 1 PUT |
| 100 条新增 | 1 GET + 1 PUT | 1 GET + 1 PUT |
| 编辑、完成和已确认删除 | 1 GET + 1 PUT | 1 GET + 1 PUT |
| 编辑与未确认删除 | 1 GET，零写入 | 1 GET，零写入 |
| 编辑与无效 ID | 1 GET，零写入 | 1 GET，零写入 |

测试通过安装包清单中的可执行入口启动真实 Node 子进程，连接独立的回环 HTTP WebDAV 模拟服务。共 300 个唯一 ID，编辑、完成和软删除状态符合预期，设置与设备 ID 保持原值，拒绝的批次未改变数据。此证据不涵盖生产 WebDAV、系统全局命令注册或设备界面。
