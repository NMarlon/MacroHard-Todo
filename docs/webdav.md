# WebDAV sync

[Documentation](README.md) · [简体中文](webdav.zh-CN.md)

Point the desktop and mobile apps at the same writable WebDAV directory. If both devices already contain tasks, [back up your desktop data](storage.md) before the first merge.

## Jianguoyun example

1. Create a folder named `MyTasks`. Generate an app password under the account security settings on Jianguoyun's website.
2. Open **Settings → WebDAV Sync**, choose the Jianguoyun preset and enter `https://dav.jianguoyun.com/dav/MyTasks`, your login email and the app password.
3. Select **Test connection**, then **Save & Sync**. The app uses `MacroHardTodo/data.json` inside this directory. Enter only the parent directory URL.
4. Wait for the first sync to finish before configuring the same directory on your second device. If encryption is enabled, use the same encryption password on both devices.

## Verify and troubleshoot

Create a test task on the first device. Sync it, then sync the second device. Mark the task complete there and sync in reverse order. Check that the original task now shows as complete.

- For authentication errors, check your email and app password. For a missing directory, check the URL and folder capitalization.
- If the connection works but tasks are missing, verify that you saved and synced the same folder on both devices.
- When both devices edit the same task, a later change can replace earlier edits. Sync before switching devices.

Once sync works, you can optionally [connect an AI assistant](ai-setup.md).
