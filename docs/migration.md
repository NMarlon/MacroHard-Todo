# Import from Microsoft To Do

[Documentation](README.md) · [简体中文](migration.zh-CN.md)

The desktop wizard reads lists and tasks through Microsoft Graph using a built-in read-only public client ID (`Tasks.Read`). [Export a backup](storage.md) before your first import.

## Import and verify

1. Open **Settings → Sync & Data → Import from Microsoft To Do**.
2. Click **Sign in with Microsoft** and complete the device code sign-in in your browser.
3. Preview list and task counts, select the lists to import, and confirm.
4. Review created and skipped counts, then spot-check a task with steps, a due date, or a reminder.

- Imports include completion status, steps, importance, supported recurrence rules, and plain-text notes. Historical My Day assignments, flagged emails, list groups, and attachments are not imported.
- The wizard reuses lists by source ID or name and skips existing tasks by source ID. Use [WebDAV](webdav.md) to sync imported lists to mobile.
- If a device code expires, restart authorization.

## Use a custom client ID (optional)

Expand **Advanced: Use custom client ID** in the wizard to use your own Entra app registration:

1. Sign in to [Azure Portal](https://portal.azure.com) and open **Microsoft Entra ID → App registrations → New registration**.
2. Enter a name, choose an account type supporting personal Microsoft accounts, leave the redirect URI empty, and copy the **Application (client) ID**.
3. Under **Authentication**, allow public client flows and save. Under **API permissions**, add the delegated Microsoft Graph permission `Tasks.Read` (the wizard also requests `offline_access`).
