# 阅读路径与兼容性

| 读者目标 | 入口 | 终点 |
| --- | --- | --- |
| 试用或安装 | README 顶部、官网首屏 | 在线 Demo、正式 Release、对应平台教程 |
| 同步或迁移 | README 快速开始、官网功能区 | 对应语言的操作指南和验证步骤 |
| 配置 AI | 文档中心、官网 AI 区 | AI 快速接入，再链接 MCP 参考 |
| 本地开发 | README 开发段 | 构建说明、测试命令与仓库结构 |

## 内容归属

两份 README 使用同一章节顺序。首屏提供直接入口，保留一张主演示，长图集折叠。docs/README.md 与 docs/README.zh-CN.md 按使用场景索引。新增 docs 下的 shortcuts、storage、webdav、migration、development 双语 Markdown。原有教程保留路径，ai-agent-bridge.md 引导到新索引。操作步骤只在对应教程维护，根目录使用相对链接，移动截图引用时重新计算路径。

## 官网

Pages 只复制官网、截图和演示等静态产物，不发布 Markdown。官网通过现有 data-href-en 和 data-href-zh 指向 GitHub master 上的两份索引与相应教程。沿用 app.js 正式 Release 查询逻辑，请求失败时仍可前往 Releases。核对默认 HTML 和双语字典。

首屏与演示后依次展示功能、同步与小组件、迁移、外观、AI、下载、FAQ。保留已有锚点及交互依赖的 DOM ID，桌面和移动导航顺序一致。FAQ 使用原生 details。新增内容复用现有样式和截图。

## 风险与回退

调整区块可能影响滚动定位、演示初始化及移动菜单。按文档、README、官网分组验证，回退时先撤销入口再撤销目标页面，保留原教程和静态资源。
