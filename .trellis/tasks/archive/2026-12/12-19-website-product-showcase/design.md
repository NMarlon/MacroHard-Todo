# 展示设计

沿用 website/index.html、styles.css 和 app.js。保留原有锚点、语言切换、Demo iframe、版本查询和下载回退。GitHub 放导航。首屏用 demo-seed.js 提供日常任务。图文交错展示小组件、同步和日历，辅助功能收进紧凑列表。迁移与 AI 先显示结果，访客可展开操作。

同步和 AI 采用带示例标识的 HTML，切换状态不连接真实账号。使用按钮和 details，保留键盘操作。窄屏单列，同一时间聚焦一个设备，避免依赖悬停和自动轮播。减少动画偏好下直接呈现结果。

采集脱敏示例，按 Pages 打包规则优先复用 docs/screenshots 顶层 PNG 和 wallpapers 子目录 WebP。图片声明尺寸，首屏外延迟加载。历史小组件参考稿不作实拍。回退时同步还原 HTML、样式、脚本和素材。
