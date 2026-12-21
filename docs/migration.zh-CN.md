# 从 Microsoft To Do 迁移

[文档中心](README.zh-CN.md) · [English](migration.md)

桌面端向导内置只读公共客户端 ID（`Tasks.Read`），通过 Microsoft Graph 读取清单和任务。首次导入前建议先[导出备份](storage.zh-CN.md)。

## 导入与核对

1. 打开桌面端 **设置 → 同步与数据 → 从微软 To Do 迁移**。
2. 点击 **登录微软账号**，按提示在浏览器中输入设备码完成授权。
3. 预览各清单与任务数量，勾选需要迁入的清单并确认导入。
4. 核对新建和跳过数量，抽查一项带步骤、截止日期或提醒的任务。

- 导入包含完成状态、子步骤、重要标记、支持的重复规则和纯文本备注；「我的一天」历史安排、已标记邮件、清单分组和附件不在此范围。
- 向导按来源 ID 或名称复用清单、按来源 ID 跳过已有任务；移动端可通过 [WebDAV](webdav.zh-CN.md) 获取导入结果。
- 设备码过期后重新发起授权即可。

## 使用自定义客户端 ID（可选）

如需使用自己注册的 Entra 应用，展开向导下方的 **高级：使用自定义应用 ID** 并填入：

1. 登录 [Azure Portal](https://portal.azure.com)，进入 **Microsoft Entra ID → 应用注册 → 新注册**。
2. 填写名称，选择支持个人 Microsoft 账户的类型，重定向 URI 留空，复制 **应用程序（客户端）ID**。
3. 在 **身份验证** 中允许公共客户端流并保存；在 **API 权限** 中添加 Microsoft Graph 委托权限 `Tasks.Read`（向导同时会请求 `offline_access`）。
