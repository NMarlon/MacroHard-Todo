# 执行与验收

- [x] 启动前确认首期范围、工作树与当前小组件任务状态，检查并保留并行修改。
- [x] 对照应用命令、快捷键、存储及同步实现提取五组教程，完成中英文索引，检查原 AI、MCP、iOS 链接。
- [x] 同步重排根目录两份 README，核对目录锚点、语言切换、折叠图集和下载路径。
- [x] 修改 website/index.html、app.js、styles.css，核对导航、功能展示、迁移前提、下载指引与 FAQ。避免改动 demo-seed.js 和 Pages 部署。
- [x] 运行 node --check website/app.js 和 git diff --check。逐一解析两份 README 及 docs 下的相对链接、图片、标题锚点，比较双语章节与目标语言。检查 git status --short 中的新文件。
- [x] 按 .github/workflows/pages.yml 在临时预览目录组装站点。桌面 1440px、手机 390px 各检查中英文菜单与锚点、Demo、壁纸、迁移、FAQ、下载和 iOS 教程。测试 Release 查询失败时的回退。记录无法覆盖的环境。
- [x] 按项目要求运行 npm run verify 并记录结果。按 design.md 中的依赖顺序处理回退，不覆盖其他任务。

## 2026-12-19 验收记录

通过 npm run verify、node --check website/app.js、git diff --check、双语标题层级及 235 处链接与资源引用检查。按 Pages 流程本地组装，Chrome 1440×900 与 390×844 下检查双语导航、文档目标、FAQ、迁移首步及壁纸切换。正式版本接口返回 v0.3.0，模拟接口失败时六个平台均可跳转 Releases。未执行真实安装、迁移或远端同步。

原页面与改版页面的 Demo 均有 Tauri invoke 不可用、回退到 KV 缓存的日志。已验证勾选任务和重置可用。未改动 Demo 存储实现。
