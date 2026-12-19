# 从 Microsoft To Do 迁移

[文档中心](README.zh-CN.md) · [English](migration.md)

桌面端向导通过 Microsoft Graph 读取清单和任务。你需要 Microsoft 账户和可注册应用的 Entra 目录。首次导入前建议[导出备份](storage.zh-CN.md)。

## 准备客户端 ID

1. 登录 [Azure Portal](https://portal.azure.com)，进入 **Microsoft Entra ID → 应用注册 → 新注册**。
2. 填写名称，选择支持个人 Microsoft 账户的类型，重定向 URI 留空，注册后复制 **应用程序（客户端）ID**。
3. 在 **身份验证** 中允许公共客户端流并保存。在 **API 权限** 中添加 Microsoft Graph 委托权限 `Tasks.Read`。向导还会申请 `offline_access`。

## 导入与核对

打开 **设置 → 从微软 To Do 迁移**，粘贴客户端 ID，按照向导在浏览器完成设备码授权。预览清单和任务数，勾选所需清单并确认导入。核对新建和跳过数量，抽查一项带步骤、截止日期或提醒的任务。

- 导入包括完成状态、子步骤、重要标记、支持的重复规则和纯文本备注。请另行处理「我的一天」历史安排、已标记邮件、清单分组和附件。
- 向导按来源 ID 或名称复用清单，按来源 ID 跳过已有任务。重复导入不会刷新已有任务。移动端可通过 [WebDAV](webdav.zh-CN.md) 获取导入结果。
- 授权失败时，核对客户端 ID、公共客户端流和委托权限。设备码过期后重新发起授权。
