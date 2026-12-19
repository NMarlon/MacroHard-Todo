# 桌面数据与备份

[文档中心](README.zh-CN.md) · [English](storage.md)

升级或更换电脑前，打开 **设置 → 备份与存储 → 导出数据 → JSON**。选择应用数据目录以外的位置，确认导出成功且文件大小不为零。若需保留本地附件，另行复制下方的 `attachments/` 目录。

## 默认数据目录

- Windows — `%APPDATA%\com.macrohardtodo.app\`
- macOS — `~/Library/Application Support/com.macrohardtodo.app/`
- Linux — `~/.local/share/com.macrohardtodo.app/`

在文件管理器中打开对应路径。Linux 若设置了 `XDG_DATA_HOME`，请在该目录下查找应用文件夹。

## 文件用途

- `todo-data.json` 保存主数据。请使用应用管理任务，避免直接编辑。
- `backups/todo-YYYY-MM-DD.json` 保存当天首次写入前的已有数据，最多保留 21 份。没有写入的日期可能没有快照。
- `attachments/` 存放本地附件和自定义图片。
- `logs/app.log` 是轮转日志。导出失败时，先检查目标目录写入权限和可用空间，再查看日志。

[WebDAV 同步](webdav.zh-CN.md)会传播修改和删除。请单独保留备份。
