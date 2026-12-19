# Desktop data and backups

[Documentation](README.md) · [简体中文](storage.zh-CN.md)

Before upgrading or changing computers, open **Settings → Backup & storage → Export data → JSON**. Save outside the app data directory. Check that the export succeeds and the file is nonempty. Copy the `attachments/` folder separately to keep local files.

## Default data directories

- Windows — `%APPDATA%\com.macrohardtodo.app\`
- macOS — `~/Library/Application Support/com.macrohardtodo.app/`
- Linux — `~/.local/share/com.macrohardtodo.app/`

Open the path in your file manager. On Linux, check under `XDG_DATA_HOME` if you set it.

## Files

- `todo-data.json` holds the main database. Manage tasks through the app to avoid file conflicts.
- `backups/todo-YYYY-MM-DD.json` captures existing data before the first write of the day. The app keeps up to 21 snapshots. Days without writes may have no snapshot.
- `attachments/` holds local attachments and custom images.
- `logs/app.log` contains rotating diagnostics. If export fails, check destination permissions and free space before inspecting the log.

[WebDAV sync](webdav.md) propagates edits and deletions. Keep an independent backup.
